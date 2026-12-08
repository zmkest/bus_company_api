import { Module } from '@nestjs/common';
import { PassengerService } from './passenger.service.js';
import { PassengerController } from './passenger.controller.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { UserService } from '../../identity/user/user.service.js';

@Module({
  controllers: [PassengerController],
  providers: [PassengerService, PrismaService, UserService],
})
export class PassengerModule {}
