import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service.js';
import { UserRole } from '../../generated/prisma/enums.js';
import { CreateCrewMemberDto } from './dto/create-crew-member.dto.js';

@Injectable()
export class CrewService {
  constructor(private readonly prisma: PrismaService) {}

  async create(dto: CreateCrewMemberDto) {
    const { document, userId } = dto;

    const existing = await this.prisma.crewMember.findUnique({ where: { document } });
    if (existing) {
      throw new ConflictException(
        `El tripulante con el documento ${document} ya se encuentra registrado`,
      );
    }

    if (userId !== undefined) await this.validateUserLink(userId);

    return this.prisma.crewMember.create({ data: dto });
  }

  private async validateUserLink(userId: number) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { role: true, isActive: true, crewMember: { select: { id: true } } },
    });

    if (!user) throw new NotFoundException('El usuario no existe');
    if (!user.isActive) throw new BadRequestException('El usuario está inactivo');
    if (user.role !== UserRole.DRIVER) {
      throw new BadRequestException('Solo se puede vincular un usuario con rol DRIVER');
    }
    if (user.crewMember) {
      throw new ConflictException('El usuario ya está vinculado a otro tripulante');
    }
  }
}
