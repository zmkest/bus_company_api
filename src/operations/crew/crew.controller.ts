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
import { CrewService } from './crew.service.js';
import { CreateCrewMemberDto } from './dto/create-crew-member.dto.js';
import { FindCrewMembersQueryDto } from './dto/find-crew-members-query.dto.js';
import { AuthGuard } from '../../identity/auth/common/guards/auth.guard.js';
import { RoleGuard } from '../../common/guards/role.guard.js';
import { Roles } from '../../common/decorators/roles-user.decorator.js';
import { UserRole } from '../../generated/prisma/enums.js';
import { UpdateCrewMemberDto } from './dto/update-crew.dto.js';
import { UpdateStatusCrewDto } from './dto/update-crew-status.dto.js';
import { FindAvailableCrewMembersQueryDto } from './dto/find-available-crew-query.dto.js';
import { AssignCrewToTripDto } from './dto/assign-crew-to-trip.dto.js';
import { CurrentUserId } from '../../common/decorators/current-user.decorator.js';
import { CurrentUserRole } from '../../common/decorators/current-user-role.decorator.js';
import { FindTripHistoryQueryDto } from './dto/find-trip-history-query.dto.js';

@Controller('crew')
export class CrewController {
  constructor(private readonly crewService: CrewService) {}

  @UseGuards(AuthGuard, RoleGuard)
  @Roles(UserRole.ADMIN)
  @Post()
  create(@Body() dto: CreateCrewMemberDto) {
    return this.crewService.create(dto);
  }

  @UseGuards(AuthGuard, RoleGuard)
  @Roles(UserRole.ADMIN, UserRole.OPERATOR)
  @Post('assign-to-trip')
  assignToTrip(@Body() dto: AssignCrewToTripDto) {
    return this.crewService.assignToTrip(dto);
  }

  @UseGuards(AuthGuard, RoleGuard)
  @Roles(UserRole.ADMIN, UserRole.OPERATOR)
  @Get()
  findAll(@Query() query: FindCrewMembersQueryDto) {
    return this.crewService.findAll(query);
  }

  @UseGuards(AuthGuard, RoleGuard)
  @Roles(UserRole.ADMIN, UserRole.OPERATOR)
  @Get('expired-licenses')
  findExpiredLicenses(@Query() query: FindCrewMembersQueryDto) {
    return this.crewService.findExpiredLicenses(query);
  }

  @UseGuards(AuthGuard, RoleGuard)
  @Roles(UserRole.ADMIN, UserRole.OPERATOR)
  @Get('available-members')
  findAvailableCrewMembers(@Query() query: FindAvailableCrewMembersQueryDto) {
    return this.crewService.findAvailableCrewMembers(query);
  }

  @UseGuards(AuthGuard, RoleGuard)
  @Roles(UserRole.ADMIN, UserRole.OPERATOR, UserRole.DRIVER)
  @Get('trip/:id')
  findCrewOfATrip(
    @Param('id', ParseIntPipe) tripId: number,
    @CurrentUserId() userId: number,
    @CurrentUserRole() role: UserRole,
  ) {
    return this.crewService.findCrewOfATrip(tripId, { id: userId, role });
  }

  @UseGuards(AuthGuard, RoleGuard)
  @Roles(UserRole.ADMIN, UserRole.OPERATOR)
  @Get(':id')
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.crewService.findOne(id);
  }

  @UseGuards(AuthGuard, RoleGuard)
  @Roles(UserRole.ADMIN, UserRole.OPERATOR)
  @Get(':id/trip-history')
  findTripHistoryByCrewMember(
    @Param('id', ParseIntPipe) id: number,
    @Query() query: FindTripHistoryQueryDto,
  ) {
    return this.crewService.findTripHistoryByCrewMember(id, query);
  }

  @UseGuards(AuthGuard, RoleGuard)
  @Roles(UserRole.ADMIN)
  @Patch(':id')
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateCrewMemberDto) {
    return this.crewService.update(id, dto);
  }

  @UseGuards(AuthGuard, RoleGuard)
  @Roles(UserRole.ADMIN, UserRole.OPERATOR)
  @Patch(':id/status')
  updateStatus(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateStatusCrewDto) {
    return this.crewService.updateStatus(id, dto);
  }

  @UseGuards(AuthGuard, RoleGuard)
  @Roles(UserRole.ADMIN)
  @Delete(':id')
  delete(@Param('id', ParseIntPipe) id: number) {
    return this.crewService.delete(id);
  }

  @UseGuards(AuthGuard, RoleGuard)
  @Roles(UserRole.ADMIN, UserRole.OPERATOR)
  @Delete(':id/trip/:tripId')
  deleteFromTrip(
    @Param('id', ParseIntPipe) id: number,
    @Param('tripId', ParseIntPipe) tripId: number,
  ) {
    return this.crewService.deleteFromTrip(id, tripId);
  }
}
