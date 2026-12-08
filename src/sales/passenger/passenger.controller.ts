import { Body, Controller, Post, UseGuards } from '@nestjs/common';
import { PassengerService } from './passenger.service.js';
import { AuthGuard } from '../../identity/auth/common/guards/auth.guard.js';
import { RoleGuard } from '../../common/guards/role.guard.js';
import { Roles } from '../../common/decorators/roles-user.decorator.js';
import { UserRole } from '../../generated/prisma/enums.js';
import { CreatePassengerDto } from './dto/create-passenger.dto.js';

@Controller('passenger')
export class PassengerController {
  constructor(private readonly passengerService: PassengerService) {}

  @UseGuards(AuthGuard, RoleGuard)
  @Roles(UserRole.ADMIN, UserRole.SELLER)
  @Post()
  create(@Body() dto: CreatePassengerDto) {
    return this.passengerService.create(dto);
  }
}
