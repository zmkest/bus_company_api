import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { PassengerService } from './passenger.service.js';
import { AuthGuard } from '../../identity/auth/common/guards/auth.guard.js';
import { RoleGuard } from '../../common/guards/role.guard.js';
import { Roles } from '../../common/decorators/roles-user.decorator.js';
import { UserRole } from '../../generated/prisma/enums.js';
import { CreatePassengerDto } from './dto/create-passenger.dto.js';
import { FindPassQueryDto } from './dto/find-pass-query.dto.js';
import { UpdatePassengerDto } from './dto/update-passenger.dto.js';
import { FindTripHistoryQueryDto } from '../../operations/crew/dto/find-trip-history-query.dto.js';
import { CurrentUserId } from '../../common/decorators/current-user.decorator.js';
import { FindTicketsQueryDto } from './dto/find-tickets-query.dto.js';

@Controller('passenger')
export class PassengerController {
  constructor(private readonly passengerService: PassengerService) {}

  @UseGuards(AuthGuard, RoleGuard)
  @Roles(UserRole.ADMIN, UserRole.SELLER)
  @Post()
  create(@Body() dto: CreatePassengerDto) {
    return this.passengerService.create(dto);
  }

  @UseGuards(AuthGuard, RoleGuard)
  @Roles(UserRole.ADMIN, UserRole.SELLER)
  @Get()
  findAll(@Query() query: FindPassQueryDto) {
    return this.passengerService.findAll(query);
  }

  @UseGuards(AuthGuard, RoleGuard)
  @Roles(UserRole.PASSENGER)
  @Get('profile-tickets')
  myProfileAndTickets(@CurrentUserId() id: number, @Query() query: FindTicketsQueryDto) {
    return this.passengerService.myProfileAndTickets(id, query);
  }

  @UseGuards(AuthGuard, RoleGuard)
  @Roles(UserRole.ADMIN, UserRole.SELLER)
  @Get(':id')
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.passengerService.findOne(id);
  }

  @UseGuards(AuthGuard, RoleGuard)
  @Roles(UserRole.ADMIN, UserRole.SELLER)
  @Get(':id/trip-history')
  findTripHistory(@Param('id', ParseIntPipe) id: number, @Query() query: FindTripHistoryQueryDto) {
    return this.passengerService.findTripHistory(id, query);
  }

  @UseGuards(AuthGuard, RoleGuard)
  @Roles(UserRole.ADMIN, UserRole.SELLER)
  @Patch(':id')
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdatePassengerDto) {
    return this.passengerService.update(id, dto);
  }

  @UseGuards(AuthGuard, RoleGuard)
  @Roles(UserRole.ADMIN)
  @Delete(':id')
  delete(@Param('id', ParseIntPipe) id: number) {
    return this.passengerService.delete(id);
  }
}
