import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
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

const RESERVATION_TTL_MS = 5 * 60 * 1000;
@Injectable()
export class TicketService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly passengerService: PassengerService,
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

  async findAll(query: FindTicketsQueryDto) {
    const { page, limit, sortBy, order, tripId, passengerId, status, startDate, endDate } = query;

    const where: Prisma.TicketWhereInput = {
      tripId,
      passengerId,
      status,
      createdAt: startDate || endDate ? { gte: startDate, lte: endDate } : undefined,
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

  private ticketScope(user: { id: number; role: UserRole }): Prisma.TicketWhereInput {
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
