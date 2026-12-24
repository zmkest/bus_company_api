import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ReserveSeatDto } from './dto/reserve-seat.dto.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import {
  CrewPosition,
  PaymentMethod,
  PaymentStatus,
  TicketStatus,
  TripStatus,
  UserRole,
} from '../../generated/prisma/enums.js';
import { PassengerService } from '../passenger/passenger.service.js';
import { SellTicketDto } from './dto/sell-ticket.js';
import { Prisma } from '../../generated/prisma/client.js';
import { FindTicketsQueryDto } from './dto/find-tickets-query.dto.js';
import { paginate } from '../../common/interfaces/paginated.js';
import { ReassignTicketDto } from './dto/reassign-ticket.dto.js';
import { BoardPassengerDto } from './dto/board-passenger.dto.js';
import { TicketPdfService } from './ticket-pdf.service.js';
import { MailService } from '../../shared/services/mail.service.js';
import { SendTicketByEmailDto } from './dto/send-ticket-by-email.dto.js';
import { envs } from '../../config/envs.js';
import { formatTime } from '../../common/utils/date.utils.js';
import { AuthUser } from '../../common/interfaces/auth.interface.js';

const RESERVATION_TTL_MS = 5 * 60 * 1000;
const BOARDING_WINDOW_MS = 60 * 60 * 1000;

const placeLabel = (t: { name: string; city: { name: string } }) => `${t.name} (${t.city.name})`;

@Injectable()
export class TicketService {
  private readonly logger = new Logger(TicketService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly passengerService: PassengerService,
    private readonly ticketPdfService: TicketPdfService,
    private readonly mailService: MailService,
  ) {}

  async reserveSeat(dto: ReserveSeatDto, userId: number, role: UserRole) {
    const { seatId, tripId } = dto;
    const passenger = await this.resolvePassenger(dto, userId, role);
    return this.seatTransaction(async (tx) => {
      const now = new Date();
      const trip = await this.lockTripAndAssertSeatFree(tx, tripId, seatId, now);

      // Reservar asiento
      return tx.ticket.create({
        data: {
          tripId,
          seatId,
          passengerId: passenger.id,
          soldById: role === UserRole.SELLER ? userId : null,
          price: trip.price,
          status: TicketStatus.RESERVED,
          expiresAt: new Date(now.getTime() + RESERVATION_TTL_MS),
        },
      });
    });
  }

  async resolvePassenger(dto: ReserveSeatDto, userId: number, role: UserRole) {
    if (role === UserRole.PASSENGER) {
      const own = await this.prisma.passenger.findUnique({
        where: { userId },
      });
      if (!own) throw new ForbiddenException('Tu usuario no tiene perfil de pasajero');
      return own;
    }

    return this.passengerService.findOrCreate({
      document: dto.document,
      name: dto.name,
    });
  }

  async sellTicket(dto: SellTicketDto, userId: number) {
    const { tripId, seatId, name, document, method, reference } = dto;

    const passenger = await this.passengerService.findOrCreate({
      document,
      name,
    });

    return this.seatTransaction(async (tx) => {
      const now = new Date();
      const trip = await this.lockTripAndAssertSeatFree(tx, tripId, seatId, now);

      return tx.ticket.create({
        data: {
          tripId,
          seatId,
          passengerId: passenger.id,
          soldById: userId,
          price: trip.price,
          status: TicketStatus.PAID,
          expiresAt: null,
          payments: {
            create: {
              amount: trip.price,
              method,
              status: PaymentStatus.COMPLETED,
              // CASH no lleva comprobante; CARD/TRANSFER lo exigen
              reference: method === PaymentMethod.CASH ? null : reference,
            },
          },
        },
        include: { payments: true },
      });
    });
  }

  async lockTripAndAssertSeatFree(
    tx: Prisma.TransactionClient,
    tripId: number,
    seatId: number,
    now: Date,
  ) {
    // Viaje: Bloqueo, de fila, existe y está programado
    await tx.$queryRaw`SELECT id FROM "Trip" WHERE id = ${tripId} FOR UPDATE`;
    const trip = await tx.trip.findUnique({ where: { id: tripId } });
    if (!trip) throw new NotFoundException('Viaje no existe');
    if (trip.status !== TripStatus.SCHEDULED) {
      throw new ConflictException('El viaje se encuentra en curso o se ha cancelado');
    }

    // Asiento: existe, esta operativo y pertenece al bus del viaje
    const seat = await tx.seat.findUnique({ where: { id: seatId } });
    if (!seat) throw new NotFoundException('El asiento no existe');
    if (!seat.isOperational) {
      throw new ConflictException('El asiento no esta disponible para la venta');
    }
    if (seat.busId !== trip.busId) {
      throw new ConflictException('El asiento no pertenece a este viaje');
    }

    // Esta ocupado? (PAID, BOARDED o RESERVED vigente)
    const taken = await tx.ticket.findFirst({
      where: {
        tripId,
        seatId,
        OR: [
          { status: { in: [TicketStatus.PAID, TicketStatus.BOARDED] } },
          {
            status: TicketStatus.RESERVED,
            OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
          },
        ],
      },
      select: { id: true },
    });
    if (taken) throw new ConflictException('El asiento ya esta ocupado');

    // Cancelar reservas vencidas de este asiento
    await tx.ticket.updateMany({
      where: {
        tripId,
        seatId,
        status: TicketStatus.RESERVED,
        expiresAt: { lte: now },
      },
      data: { status: TicketStatus.CANCELLED },
    });

    return trip;
  }

  async findAll(query: FindTicketsQueryDto, scope: Prisma.TicketWhereInput = {}) {
    const { page, limit, sortBy, order, tripId, passengerId, status, startDate, endDate } = query;

    const where: Prisma.TicketWhereInput = {
      AND: [
        {
          tripId,
          passengerId,
          status,
          createdAt: startDate || endDate ? { gte: startDate, lte: endDate } : undefined,
        },
        scope,
      ],
    };

    const orderBy: Prisma.TicketOrderByWithRelationInput[] = [
      { [sortBy]: order } as Prisma.TicketOrderByWithRelationInput,
      { id: order },
    ];

    const [total, items] = await this.prisma.$transaction([
      this.prisma.ticket.count({ where }),
      this.prisma.ticket.findMany({
        where,
        orderBy,
        skip: (page - 1) * limit,
        take: limit,
        include: {
          passenger: { select: { id: true, document: true, name: true } },
          seat: true,
          trip: true,
        },
      }),
    ]);

    return paginate(items, total, page, limit);
  }

  findById(id: number, userId: number, role: UserRole) {
    return this.findOneOrFail({ id }, { id: userId, role });
  }

  findByCode(code: string, userId: number, role: UserRole) {
    return this.findOneOrFail({ code }, { id: userId, role });
  }

  async reassignTicket(id: number, dto: ReassignTicketDto, user: AuthUser) {
    return this.seatTransaction(async (tx) => {
      const now = new Date();
      const scope = this.ticketScope(user);

      const current = await tx.ticket.findFirst({
        where: { id, ...scope },
        select: { tripId: true, seatId: true },
      });
      if (!current) throw new NotFoundException('Ticket no encontrado');

      const seatId = dto.seatId;
      const tripId = dto.tripId ?? current.tripId;

      if (tripId === current.tripId && seatId === current.seatId) {
        throw new BadRequestException('El ticket ya tiene ese viaje y asiento');
      }

      const newTrip = await this.lockTripAndAssertSeatFree(tx, tripId, seatId, now);
      await tx.$queryRaw`SELECT id FROM "Ticket" WHERE id = ${id} FOR UPDATE`;

      const ticket = await tx.ticket.findFirst({
        where: { id, ...scope },
        include: { trip: { select: { status: true } } },
      });
      if (!ticket) throw new NotFoundException('Ticket no encontrado');

      // Lo leido antes de bloquear pudo cambiar: si es asi, se reintenta
      if (ticket.tripId !== current.tripId || ticket.seatId !== current.seatId) {
        throw new ConflictException('El ticket fue modificado, intenta de nuevo');
      }
      if (ticket.status !== TicketStatus.RESERVED && ticket.status !== TicketStatus.PAID) {
        throw new ConflictException(`No se puede modificar un ticket en estado ${ticket.status}`);
      }
      if (ticket.status === TicketStatus.RESERVED && ticket.expiresAt && ticket.expiresAt <= now) {
        throw new ConflictException('La reserva ya vencio');
      }
      if (ticket.trip.status !== TripStatus.SCHEDULED) {
        throw new ConflictException('El viaje original ya no esta programado');
      }

      let price = ticket.price;
      if (tripId !== ticket.tripId) {
        // Un ticket pagado solo se mueve a un viaje del mismo precio:
        // la diferencia exigiria cobrar o devolver dinero
        if (ticket.status === TicketStatus.PAID && !newTrip.price.equals(ticket.price)) {
          throw new ConflictException(
            'El nuevo viaje tiene otro precio; cancela el ticket y vende uno nuevo',
          );
        }
        price = newTrip.price;
      }

      return tx.ticket.update({
        where: { id },
        data: { tripId, seatId, price },
        include: { seat: true, trip: true },
      });
    });
  }

  async countTicketByStatus() {
    const [total, grouped] = await this.prisma.$transaction([
      this.prisma.ticket.count(),
      this.prisma.ticket.groupBy({
        by: ['status'],
        _count: {
          status: true,
        },
      }),
    ]);

    return {
      total,
      status: Object.values(TicketStatus).map((status) => ({
        status,
        cant: grouped.find((item) => item.status === status)?._count.status ?? 0,
      })),
    };
  }

  async boardPassenger(dto: BoardPassengerDto, user: AuthUser) {
    const { code, tripId } = dto;

    const ticket = await this.prisma.ticket.findFirst({
      where: { code, ...this.ticketScope(user) },
      include: {
        trip: { select: { status: true, departureAt: true } },
        seat: true,
        passenger: { select: { name: true, document: true } },
      },
    });
    if (!ticket) throw new NotFoundException('Ticket no encontrado');

    if (ticket.tripId !== tripId) {
      throw new ConflictException('El ticket pertenece a otro viaje');
    }
    if (ticket.status === TicketStatus.BOARDED) {
      throw new ConflictException('El pasajero ya abordo');
    }
    if (ticket.status !== TicketStatus.PAID) {
      throw new ConflictException(`El ticket no esta pagado (estado: ${ticket.status})`);
    }
    if (!this.isBoardingOpen(ticket.trip)) {
      throw new ConflictException('El abordaje de este viaje aun no esta habilitado');
    }

    // Transicion atomica: solo una peticion puede pasar de PAID a BOARDED
    const { count } = await this.prisma.ticket.updateMany({
      where: { id: ticket.id, status: TicketStatus.PAID },
      data: { status: TicketStatus.BOARDED },
    });
    if (count === 0) {
      throw new ConflictException('El pasajero ya abordo o el ticket cambio de estado');
    }

    return {
      id: ticket.id,
      code: ticket.code,
      status: TicketStatus.BOARDED,
      seat: ticket.seat,
      passenger: ticket.passenger,
    };
  }

  async generatePdf(id: number, user: AuthUser) {
    const ticket = await this.findOneOrFail({ id }, user);

    if (ticket.status !== TicketStatus.PAID && ticket.status !== TicketStatus.BOARDED) {
      throw new ConflictException('Solo se emite PDF de tickets pagados');
    }

    const buffer = await this.ticketPdfService.render({
      code: ticket.code,
      passengerName: ticket.passenger.name,
      passengerDocument: ticket.passenger.document,
      seat: String(ticket.seat.number),
      departureAt: ticket.trip.actualDeparture ?? ticket.trip.scheduledDeparture,
      price: ticket.price.toFixed(2),
    });

    return { buffer, filename: `ticket-${ticket.code.slice(0, 8)}.pdf` };
  }

  async sendTicketByEmail(id: number, dto: SendTicketByEmailDto, user: AuthUser) {
    const ticket = await this.prisma.ticket.findFirst({
      where: { id, ...this.ticketScope(user) },
      include: {
        trip: {
          select: {
            scheduledDeparture: true,
            estimatedArrival: true,
            bus: {
              select: {
                plate: true,
                model: true,
              },
            },
            route: {
              select: {
                destination: {
                  select: {
                    name: true,
                    city: true,
                  },
                },
                origin: {
                  select: {
                    name: true,
                    city: true,
                  },
                },
              },
            },
          },
        },
        seat: { select: { number: true } },
        passenger: { select: { name: true, document: true } },
      },
    });
    if (!ticket) throw new NotFoundException('Ticket no encontrado');

    if (ticket.status !== TicketStatus.PAID && ticket.status !== TicketStatus.BOARDED) {
      throw new ConflictException('Solo se envian tickets pagados');
    }

    const to = await this.resolveRecipient(dto, user);
    const { scheduledDeparture, estimatedArrival, route } = ticket.trip;

    const html = this.mailService.templateHtmlTicket(
      {
        passenger: ticket.passenger.name,
        busCompany: envs.company_name,
        departureDate: scheduledDeparture,
        departureTime: formatTime(scheduledDeparture),
        arrivalTime: formatTime(estimatedArrival),
        origin: placeLabel(route.origin),
        destination: placeLabel(route.destination),
        price: Number(ticket.price),
        seat: String(ticket.seat.number),
        ticketCode: ticket.code,
      },
      ticket.createdAt,
    );

    const pdf = await this.ticketPdfService.render({
      code: ticket.code,
      passengerName: ticket.passenger.name,
      passengerDocument: ticket.passenger.document,
      seat: String(ticket.seat.number),
      departureAt: scheduledDeparture,
      price: ticket.price.toFixed(2),
    });

    try {
      await this.mailService.send(`Confirmacion de compra - ${envs.company_name}`, [to], html, [
        { content: pdf, filename: `ticket-${ticket.code.slice(0, 8)}.pdf` },
      ]);
    } catch (error) {
      this.logger.error(
        `Fallo al enviar el ticket ${ticket.id}`,
        error instanceof Error ? error.stack : String(error),
      );
      throw new ServiceUnavailableException('No se pudo enviar el correo, intenta de nuevo');
    }

    return { sent: true };
  }

  findSoldBy(sellerId: number, query: FindTicketsQueryDto, user: AuthUser) {
    if (user.role !== UserRole.ADMIN && user.id !== sellerId) {
      throw new ForbiddenException('Solo puedes consultar tus propias ventas');
    }
    return this.findAll(query, { soldById: sellerId });
  }
  private async resolveRecipient(dto: SendTicketByEmailDto, user: AuthUser) {
    if (user.role === UserRole.PASSENGER) {
      const account = await this.prisma.user.findUnique({
        where: { id: user.id },
        select: { email: true },
      });
      if (!account) throw new ForbiddenException();
      return account.email;
    }

    if (!dto.email) {
      throw new BadRequestException('El correo de destino es obligatorio');
    }
    return dto.email;
  }

  private isBoardingOpen(trip: { status: TripStatus; departureAt: Date }) {
    if (trip.status === TripStatus.IN_PROGRESS) return true;
    return (
      trip.status === TripStatus.SCHEDULED &&
      trip.departureAt.getTime() - Date.now() <= BOARDING_WINDOW_MS
    );
  }

  private async findOneOrFail(
    where: Prisma.TicketWhereInput,
    user: {
      id: number;
      role: UserRole;
    },
  ) {
    const ticket = await this.prisma.ticket.findFirst({
      where: { ...where, ...this.ticketScope(user) },
      include: {
        passenger: { select: { id: true, document: true, name: true } },
        seat: true,
        trip: true,
        payments: user.role !== UserRole.DRIVER,
      },
    });

    if (!ticket) throw new NotFoundException('Ticket no encontrado');
    return ticket;
  }

  private ticketScope(user: AuthUser): Prisma.TicketWhereInput {
    switch (user.role) {
      case UserRole.PASSENGER:
        return { passenger: { userId: user.id } };
      case UserRole.DRIVER:
        return {
          trip: {
            crew: {
              some: { crewMember: { userId: user.id, position: CrewPosition.DRIVER } },
            },
          },
        };

      case UserRole.ADMIN:
      case UserRole.SELLER:
      case UserRole.OPERATOR:
        return {};
      default:
        throw new ForbiddenException('No tienes acceso a este recurso');
    }
  }

  // Transaccion para reservar/vender asientos y identificar duplicados
  private async seatTransaction<T>(work: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
    try {
      return await this.prisma.$transaction(work);
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
        throw new ConflictException('El asiento ya esta ocupado');
      }
      throw e;
    }
  }
}
