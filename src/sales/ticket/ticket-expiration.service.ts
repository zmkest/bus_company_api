import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service.js';
import { Cron, CronExpression } from '@nestjs/schedule';
import { TicketStatus } from '../../generated/prisma/enums.js';

@Injectable()
export class TicketExpirationService {
  private readonly logger = new Logger(TicketExpirationService.name);

  constructor(private readonly prisma: PrismaService) {}

  @Cron(CronExpression.EVERY_MINUTE)
  async handleCron() {
    try {
      const count = await this.expireReservations();
      if (count > 0) {
        this.logger.log(`Reservas vencidas canceladas: ${count}`);
      }
    } catch (error) {
      this.logger.error(
        'Fallo al expirar reservas',
        error instanceof Error ? error.stack : String(error),
      );
    }
  }

  async expireReservations(now = new Date()) {
    const { count } = await this.prisma.ticket.updateMany({
      where: { status: TicketStatus.RESERVED, expiresAt: { lte: now } },
      data: { status: TicketStatus.CANCELLED },
    });
    return count;
  }
}
