import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service.js';
import { CreatePassengerDto } from './dto/create-passenger.dto.js';
import { FindPassQueryDto } from './dto/find-pass-query.dto.js';
import { Prisma, TicketStatus, TripStatus } from '../../generated/prisma/client.js';
import { paginate } from '../../common/interfaces/paginated.js';
import { UpdatePassengerDto } from './dto/update-passenger.dto.js';
import { tripInclude } from '../../operations/trips/trips.service.js';
import { FindTripHistoryQueryDto } from '../../operations/crew/dto/find-trip-history-query.dto.js';
import { FindTicketsQueryDto } from './dto/find-tickets-query.dto.js';

@Injectable()
export class PassengerService {
  constructor(private readonly prisma: PrismaService) {}

  async create(dto: CreatePassengerDto) {
    return this.prisma.passenger.create({ data: dto });
  }

  // used on ticket sale
  async findOrCreate(dto: CreatePassengerDto) {
    return this.prisma.passenger.upsert({
      where: { document: dto.document },
      update: {},
      create: dto,
    });
  }

  async findAll(query: FindPassQueryDto) {
    const { limit, page, search, order, sortBy } = query;

    const where: Prisma.PassengerWhereInput = {
      ...(search && {
        OR: [
          { name: { contains: search, mode: 'insensitive' } },
          { document: { contains: search } },
        ],
      }),
    };

    const orderBy: Prisma.PassengerOrderByWithRelationInput[] = [
      { [sortBy]: order },
      { id: order },
    ];

    const [items, total] = await this.prisma.$transaction([
      this.prisma.passenger.findMany({
        where,
        orderBy,
        take: limit,
        skip: (page - 1) * limit,
      }),
      this.prisma.passenger.count({ where }),
    ]);
    return paginate(items, total, page, limit);
  }

  async findOne(id: number) {
    const pass = await this.prisma.passenger.findFirst({
      where: { id },
    });

    if (!pass) throw new NotFoundException(`El pasajero con el id #${id} no existe`);

    return pass;
  }

  async update(id: number, dto: UpdatePassengerDto) {
    await this.findOne(id);
    return this.prisma.passenger.update({
      where: { id },
      data: dto,
    });
  }

  async delete(id: number) {
    return this.prisma.$transaction(async (tx) => {
      const pass = await tx.$queryRaw<{ id: number }[]>`
            SELECT id FROM "Passenger" WHERE id = ${id} FOR UPDATE`;
      if (pass.length === 0) throw new NotFoundException('El pasajero no existe');

      const ticketsCount = await tx.ticket.count({
        where: { passengerId: id },
      });
      if (ticketsCount > 0) {
        throw new BadRequestException(
          'No se puede eliminar el pasajero porque tiene tickets asociados',
        );
      }

      return tx.passenger.delete({
        where: { id },
      });
    });
  }

  async findTripHistory(id: number, query: FindTripHistoryQueryDto) {
    const { limit, page, status, order, sortBy } = query;

    const where: Prisma.TripWhereInput = {
      status: status
        ? { equals: status }
        : {
            in: [TripStatus.IN_PROGRESS, TripStatus.COMPLETED, TripStatus.CANCELLED],
          },
      tickets: {
        some: {
          passengerId: id,
          status: TicketStatus.BOARDED,
        },
      },
    };

    const orderBy: Prisma.TripOrderByWithRelationInput[] = [{ [sortBy]: order }, { id: order }];

    const [items, total] = await this.prisma.$transaction([
      this.prisma.trip.findMany({
        where,
        orderBy,
        take: limit,
        skip: (page - 1) * limit,
        include: tripInclude,
      }),
      this.prisma.trip.count({ where }),
    ]);

    return paginate(items, total, page, limit);
  }

  async myProfileAndTickets(id: number, query: FindTicketsQueryDto) {
    const { limit, page, status, order, sortBy } = query;
    const pass = await this.findOne(id);

    const where: Prisma.TicketWhereInput = {
      ...(status && { status }),
      passengerId: id,
    };

    const orderBy: Prisma.TicketOrderByWithRelationInput[] = [{ [sortBy]: order }, { id: order }];

    const [items, total] = await this.prisma.$transaction([
      this.prisma.ticket.findMany({
        where,
        orderBy,
        take: limit,
        skip: (page - 1) * limit,
      }),
      this.prisma.ticket.count({ where }),
    ]);

    return {
      profile: pass,
      tickets: paginate(items, total, page, limit),
    };
  }
}
