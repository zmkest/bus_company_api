import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ReserveSeatDto } from './dto/reserve-seat.dto.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { TicketStatus, TripStatus, UserRole } from '../../generated/prisma/enums.js';
import { PassengerService } from '../passenger/passenger.service.js';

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
    return this.prisma.$transaction(async (tx) => {
      // Bloqueo y validación del viaje
      await tx.$queryRaw`SELECT id FROM "Trip" WHERE id = ${tripId} FOR UPDATE`;
      const trip = await tx.trip.findUnique({ where: { id: tripId } });
      if (!trip) throw new NotFoundException('Viaje no existe');
      if (trip.status !== TripStatus.SCHEDULED) {
        throw new ConflictException('El viaje se encuentra en curso o se ha cancelado');
      }

      // Validación del asiento
      const seat = await tx.seat.findUnique({ where: { id: seatId } });
      if (!seat) throw new NotFoundException('El asiento no existe');
      if (!seat.isOperational) {
        throw new ConflictException('El asiento no esta disponible para la venta');
      }
      if (seat.busId !== trip.busId) {
        throw new ConflictException('El asiento no pertenece a este viaje');
      }

      // Disponibilidad del asiento en el viaje
      const now = new Date();
      const taken = await tx.ticket.findFirst({
        where: {
          tripId,
          seatId,
          OR: [
            {
              status: {
                in: [TicketStatus.PAID, TicketStatus.BOARDED],
              },
            },
            {
              status: TicketStatus.RESERVED,
              OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
            },
          ],
        },
        select: { id: true },
      });
      if (taken) throw new ConflictException('El asiento ya esta ocupado');

      // Cancelación de ticket vencidos
      await tx.ticket.updateMany({
        where: {
          tripId,
          seatId,
          status: TicketStatus.RESERVED,
          expiresAt: { lte: now },
        },
        data: { status: TicketStatus.CANCELLED },
      });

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
}
