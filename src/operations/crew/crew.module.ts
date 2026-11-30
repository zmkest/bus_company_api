import { Module } from '@nestjs/common';
import { CrewService } from './crew.service.js';
import { CrewController } from './crew.controller.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { UserService } from '../../identity/user/user.service.js';

@Module({
  controllers: [CrewController],
  providers: [CrewService, PrismaService, UserService],
})
export class CrewModule {}
