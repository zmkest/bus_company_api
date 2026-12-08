import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service.js';
import { CreatePassengerDto } from './dto/create-passenger.dto.js';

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
}
