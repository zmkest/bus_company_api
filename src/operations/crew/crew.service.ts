import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service.js';
import { Prisma, UserRole } from '../../generated/prisma/client.js';
import { paginate } from '../../common/interfaces/paginated.js';
import { CreateCrewMemberDto } from './dto/create-crew-member.dto.js';
import { FindCrewMembersQueryDto } from './dto/find-crew-members-query.dto.js';
import { UpdateCrewMemberDto } from './dto/update-crew.dto.js';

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

  async findAll(query: FindCrewMembersQueryDto) {
    const { search, position, status, sortBy, order, page, limit } = query;

    const where: Prisma.CrewMemberWhereInput = {
      ...(position && { position }),
      ...(status && { status }),
      ...(search && {
        OR: [
          { name: { contains: search, mode: 'insensitive' } },
          { document: { contains: search } },
        ],
      }),
    };

    const orderBy: Prisma.CrewMemberOrderByWithRelationInput[] = [
      { [sortBy]: order },
      { id: order },
    ];

    const [items, total] = await this.prisma.$transaction([
      this.prisma.crewMember.findMany({
        where,
        orderBy,
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.crewMember.count({ where }),
    ]);

    return paginate(items, total, page, limit);
  }

  async findOne(id: number) {
    const crew = await this.prisma.crewMember.findUnique({ where: { id } });
    if (!crew) throw new NotFoundException('El tripulante no existe');
    return crew;
  }

  async update(id: number, dto: UpdateCrewMemberDto) {
    await this.findOne(id);
    return await this.prisma.crewMember.update({
      where: { id },
      data: dto,
    });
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
