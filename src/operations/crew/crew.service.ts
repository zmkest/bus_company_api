import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service.js';
import {
  CrewPosition,
  CrewStatus,
  Prisma,
  TripStatus,
  UserRole,
} from '../../generated/prisma/client.js';
import { paginate } from '../../common/interfaces/paginated.js';
import { CreateCrewMemberDto } from './dto/create-crew-member.dto.js';
import { FindCrewMembersQueryDto } from './dto/find-crew-members-query.dto.js';
import { UpdateCrewMemberDto } from './dto/update-crew.dto.js';
import { UpdateStatusCrewDto } from './dto/update-crew-status.dto.js';
import { validateLicense } from './rules/crew.rules.js';
import { FindAvailableCrewMembersQueryDto } from './dto/find-available-crew-query.dto.js';
import { AssignCrewToTripDto } from './dto/assign-crew-to-trip.dto.js';
import { FindTripHistoryQueryDto } from './dto/find-trip-history-query.dto.js';

@Injectable()
export class CrewService {
  constructor(private readonly prisma: PrismaService) {}

  async create(dto: CreateCrewMemberDto) {
    const { document, userId, licenseExpiresAt, licenseNumber, position } = dto;

    validateLicense({
      role: position,
      licenseNumber: licenseNumber ?? null,
      licenseExpiresAt: licenseExpiresAt ?? null,
    });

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
    const { position, licenseNumber, licenseExpiresAt } = dto;
    const crew = await this.findOne(id);

    const updatePosition = position ?? crew.position;
    const updateLicenseNumber = licenseNumber ?? crew.licenseNumber;
    const updateLicenseExpiresAt = licenseExpiresAt ?? crew.licenseExpiresAt;

    if (
      updatePosition === CrewPosition.DRIVER &&
      (position !== undefined || licenseNumber !== undefined || licenseExpiresAt !== undefined)
    ) {
      validateLicense({
        role: updatePosition,
        licenseNumber: updateLicenseNumber,
        licenseExpiresAt: updateLicenseExpiresAt,
      });
    }

    return await this.prisma.crewMember.update({
      where: { id },
      data: dto,
    });
  }

  async updateStatus(id: number, dto: UpdateStatusCrewDto) {
    const { status } = dto;
    const crew = await this.findOne(id);

    if (crew.status === status) {
      throw new BadRequestException(`El tripulante ya tiene el estado ${status}`);
    }

    // Reactivar o cambios sin impacto en viajes
    if (status === CrewStatus.ACTIVE) {
      return this.prisma.crewMember.update({ where: { id }, data: { status } });
    }

    return this.prisma.$transaction(
      async (tx) => {
        // 1. Bloqueo por viaje en curso
        const inProgress = await tx.tripCrew.findMany({
          where: { crewMemberId: id, trip: { status: TripStatus.IN_PROGRESS } },
          select: { tripId: true },
        });

        if (inProgress.length > 0) {
          throw new ConflictException(
            'El tripulante tiene un viaje en curso y no se puede cambiar su estado',
          );
        }

        // 2. Viajes programados donde está asignado
        const scheduled = await tx.tripCrew.findMany({
          where: { crewMemberId: id, trip: { status: TripStatus.SCHEDULED } },
          select: { tripId: true },
        });
        const tripIds = scheduled.map((s) => s.tripId);

        // 3. Desasignar + cambiar estado (atómico)
        await tx.tripCrew.deleteMany({
          where: { crewMemberId: id, tripId: { in: tripIds } },
        });

        const updated = await tx.crewMember.update({
          where: { id },
          data: { status },
        });

        // 4. Estado final de esos viajes
        const trips = await tx.trip.findMany({
          where: { id: { in: tripIds } },
          select: {
            id: true,
            scheduledDeparture: true,
            route: {
              select: {
                origin: { select: { name: true } },
                destination: { select: { name: true } },
              },
            },
            crew: {
              select: { crewMember: { select: { position: true, status: true } } },
            },
          },
        });

        const unassignedTrips = trips.map((t) => ({
          tripId: t.id,
          scheduledDeparture: t.scheduledDeparture,
          route: `${t.route.origin.name} → ${t.route.destination.name}`,
          needsReplacement:
            crew.position === CrewPosition.DRIVER &&
            !t.crew.some(
              (c) =>
                c.crewMember.position === CrewPosition.DRIVER &&
                c.crewMember.status === CrewStatus.ACTIVE,
            ),
        }));

        return {
          crew: updated,
          summary: {
            totalUnassigned: unassignedTrips.length,
            totalNeedingReplacement: unassignedTrips.filter((t) => t.needsReplacement).length,
          },
        };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  }

  async delete(id: number) {
    await this.findOne(id);

    const assignments = await this.prisma.tripCrew.count({
      where: { crewMemberId: id },
    });

    if (assignments > 0) {
      throw new ConflictException(
        'El tripulante tiene viajes asociados. Cámbiale el estado a INACTIVE en lugar de eliminarlo',
      );
    }

    try {
      return await this.prisma.crewMember.delete({ where: { id } });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError) {
        if (e.code === 'P2003') {
          throw new ConflictException(
            'El tripulante fue asignado a un viaje; no se puede eliminar',
          );
        }
        if (e.code === 'P2025') {
          throw new NotFoundException('El tripulante ya no existe');
        }
      }
      throw e;
    }
  }

  async findExpiredLicenses(query: FindCrewMembersQueryDto) {
    const { search, position, status, sortBy, order, page, limit } = query;
    const date = new Date();
    date.setDate(date.getDate() + 30);

    const where: Prisma.CrewMemberWhereInput = {
      ...(position && { position }),
      ...(status && { status }),
      ...(search && {
        OR: [
          { name: { contains: search, mode: 'insensitive' } },
          { document: { contains: search } },
        ],
      }),
      licenseExpiresAt: { lt: date },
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

    const expiredItems = items.map((crew) => ({
      document: crew.document,
      name: crew.name,
      licenseNumber: crew.licenseNumber,
      licenseExpiresAt: crew.licenseExpiresAt,
      status: crew.status,
      expired: crew.licenseExpiresAt ? crew.licenseExpiresAt < new Date() : false,
      daysUntilExpiration: crew.licenseExpiresAt
        ? Math.ceil(
            (crew.licenseExpiresAt.getTime() - new Date().getTime()) / (1000 * 60 * 60 * 24),
          )
        : null,
    }));
    return paginate(expiredItems, total, page, limit);
  }

  async findAvailableCrewMembers(query: FindAvailableCrewMembersQueryDto) {
    const { limit, page, order, sortBy, startDate, endDate, position } = query;

    const where: Prisma.CrewMemberWhereInput = {
      status: CrewStatus.ACTIVE,
      ...(position && { position }),
      AND: [
        {
          OR: [{ position: CrewPosition.ASSISTANT }, { licenseExpiresAt: { gte: endDate } }],
        },
        {
          trips: {
            none: {
              trip: {
                status: { not: TripStatus.CANCELLED },
                scheduledDeparture: { lt: endDate },
                scheduledArrival: { gt: startDate },
              },
            },
          },
        },
      ],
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

  // TRIP CREW ASSIGNMENT
  async assignToTrip(dto: AssignCrewToTripDto) {
    const { tripId, crewMemberIds } = dto;
    return await this.prisma.$transaction(async (tx) => {
      const trip = await tx.trip.findUnique({ where: { id: tripId } });
      if (!trip) throw new NotFoundException('Viaje no encontrado');

      if (trip.status !== TripStatus.SCHEDULED) {
        throw new BadRequestException('Solo se puede asignar a viajes programados');
      }

      const members = await tx.crewMember.findMany({
        where: { id: { in: crewMemberIds } },
      });

      if (members.length !== crewMemberIds.length) {
        throw new NotFoundException('Uno o más tripulantes no existen');
      }

      const notActive = members.filter((m) => m.status !== CrewStatus.ACTIVE);
      if (notActive.length) {
        throw new BadRequestException(
          `Tripulantes no activos: ${notActive.map((m) => m.id).join(', ')}`,
        );
      }

      const drivers = members.filter((m) => m.position === CrewPosition.DRIVER);
      if (!drivers.length) {
        throw new BadRequestException('Debe asignarse al menos un conductor');
      }

      const expiredDriver = drivers.find(
        (d) => !d.licenseExpiresAt || d.licenseExpiresAt < trip.estimatedArrival,
      );
      if (expiredDriver) {
        throw new BadRequestException(
          `Conductor ${expiredDriver.id} sin licencia vigente para este viaje`,
        );
      }

      const conflicts = await tx.tripCrew.findMany({
        where: {
          crewMemberId: { in: crewMemberIds },
          tripId: { not: tripId },
          trip: {
            status: { not: TripStatus.CANCELLED },
            scheduledDeparture: { lt: trip.estimatedArrival },
            estimatedArrival: { gt: trip.scheduledDeparture },
          },
        },
        select: { crewMemberId: true, tripId: true },
      });

      if (conflicts.length) {
        throw new ConflictException('Tripulantes con viajes solapados');
      }

      const data = crewMemberIds.map((crew) => ({ tripId: tripId, crewMemberId: crew }));
      await tx.tripCrew.createMany({
        data,
        skipDuplicates: true,
      });

      return tx.trip.findUnique({
        where: { id: tripId },
        include: { crew: { include: { crewMember: true } } },
      });
    });
  }

  async deleteFromTrip(crewMemberId: number, tripId: number) {
    return this.prisma.$transaction(async (tx) => {
      const trips = await tx.$queryRaw<{ id: number; status: TripStatus }[]>`
      SELECT id, status FROM "Trip" WHERE id = ${tripId} FOR UPDATE`;
      const trip = trips[0];

      if (!trip) throw new NotFoundException('El viaje no existe');
      if (trip.status !== TripStatus.SCHEDULED) {
        throw new ConflictException(`No se puede modificar un viaje en estado ${trip.status}`);
      }

      const { count } = await tx.tripCrew.deleteMany({ where: { tripId, crewMemberId } });
      if (count === 0) throw new NotFoundException('El tripulante no está asignado a este viaje');

      return `El tripulante #${crewMemberId} ha sido eliminado del viaje #${tripId}`;
    });
  }

  async findCrewOfATrip(tripId: number, user: { id: number; role: UserRole }) {
    const isPrivileged = user.role === UserRole.ADMIN || user.role === UserRole.OPERATOR;
    const trip = await this.prisma.trip.findFirst({
      where: {
        id: tripId,
        ...(!isPrivileged && {
          crew: {
            some: {
              crewMember: { userId: user.id, position: CrewPosition.DRIVER },
            },
          },
        }),
      },
      select: {
        crew: {
          select: {
            crewMember: {
              select: { id: true, name: true, document: true, position: true, status: true },
            },
          },
        },
      },
    });
    if (!trip) throw new NotFoundException('El viaje no existe');
    return trip.crew.map((c) => c.crewMember);
  }

  async findTripHistoryByCrewMember(id: number, query: FindTripHistoryQueryDto) {
    const { limit, page, order, sortBy, status } = query;
    const where: Prisma.TripWhereInput = {
      ...(status && { status }),
      crew: {
        some: {
          crewMemberId: id,
        },
      },
    };

    const select = {
      id: true,
      scheduledDeparture: true,
      estimatedArrival: true,
      price: true,
      status: true,
      durationMinutes: true,
      bus: {
        select: {
          model: true,
          plate: true,
          year: true,
        },
      },
      route: {
        select: {
          origin: {
            select: {
              name: true,
              city: {
                select: {
                  name: true,
                },
              },
            },
          },
          destination: {
            select: {
              name: true,
              city: {
                select: {
                  name: true,
                },
              },
            },
          },
        },
      },
    } satisfies Prisma.TripSelect;

    const orderBy: Prisma.TripOrderByWithRelationInput[] = [{ [sortBy]: order }, { id: order }];

    const [items, total] = await this.prisma.$transaction([
      this.prisma.trip.findMany({
        where,
        orderBy,
        take: limit,
        skip: (page - 1) * limit,
        select,
      }),
      this.prisma.trip.count({ where }),
    ]);

    return paginate(items, total, page, limit);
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
