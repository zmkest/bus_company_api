import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service.js';
import { CreatePassengerDto } from './dto/create-passenger.dto.js';
import { FindPassQueryDto } from './dto/find-pass-query.dto.js';
import { Prisma } from '../../generated/prisma/client.js';
import { paginate } from '../../common/interfaces/paginated.js';
import { UpdatePassengerDto } from './dto/update-passenger.dto.js';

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
}
