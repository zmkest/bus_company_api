import { Module } from '@nestjs/common';
import { PassengerModule } from './passenger/passenger.module.js';
import { TicketModule } from './ticket/ticket.module.js';

@Module({
  imports: [PassengerModule, TicketModule],
})
export class SalesModule {}
