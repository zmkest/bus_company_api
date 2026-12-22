import { Module } from '@nestjs/common';
import { TicketService } from './ticket.service.js';
import { TicketController } from './ticket.controller.js';
import { UserService } from '../../identity/user/user.service.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { PassengerService } from '../passenger/passenger.service.js';
import { TicketExpirationService } from './ticket-expiration.service.js';
import { TicketPdfService } from './ticket-pdf.service.js';
import { MailService } from '../../shared/services/mail.service.js';

@Module({
  controllers: [TicketController],
  providers: [
    TicketService,
    UserService,
    PrismaService,
    PassengerService,
    TicketExpirationService,
    TicketPdfService,
    MailService,
  ],
})
export class TicketModule {}
