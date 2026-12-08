import { Module } from '@nestjs/common';
import { PassengerModule } from './passenger/passenger.module.js';

@Module({
  imports: [PassengerModule],
})
export class SalesModule {}
