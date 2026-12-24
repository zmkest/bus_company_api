import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  ParseIntPipe,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  StreamableFile,
  UseGuards,
} from '@nestjs/common';
import { TicketService } from './ticket.service.js';
import { AuthGuard } from '../../identity/auth/common/guards/auth.guard.js';
import { RoleGuard } from '../../common/guards/role.guard.js';
import { Roles } from '../../common/decorators/roles-user.decorator.js';
import { UserRole } from '../../generated/prisma/enums.js';
import { ReserveSeatDto } from './dto/reserve-seat.dto.js';
import { CurrentUserId } from '../../common/decorators/current-user.decorator.js';
import { CurrentUserRole } from '../../common/decorators/current-user-role.decorator.js';
import { SellTicketDto } from './dto/sell-ticket.js';
import { FindTicketsQueryDto } from './dto/find-tickets-query.dto.js';
import { ReassignTicketDto } from './dto/reassign-ticket.dto.js';
import { BoardPassengerDto } from './dto/board-passenger.dto.js';
import { SendTicketByEmailDto } from './dto/send-ticket-by-email.dto.js';
import { Throttle } from '@nestjs/throttler';

@Controller('ticket')
export class TicketController {
  constructor(private readonly ticketService: TicketService) {}

  @UseGuards(AuthGuard, RoleGuard)
  @Roles(UserRole.SELLER, UserRole.PASSENGER)
  @Post('reserve-seat')
  reserveSeat(
    @Body() dto: ReserveSeatDto,
    @CurrentUserId() userId: number,
    @CurrentUserRole() role: UserRole,
  ) {
    return this.ticketService.reserveSeat(dto, userId, role);
  }

  @UseGuards(AuthGuard, RoleGuard)
  @Roles(UserRole.SELLER, UserRole.ADMIN)
  @Post('sell-ticket')
  sellTicket(@Body() dto: SellTicketDto, @CurrentUserId() userId: number) {
    return this.ticketService.sellTicket(dto, userId);
  }

  @UseGuards(AuthGuard, RoleGuard)
  @Roles(UserRole.ADMIN, UserRole.SELLER)
  @Get()
  findAll(@Query() query: FindTicketsQueryDto) {
    return this.ticketService.findAll(query);
  }

  @UseGuards(AuthGuard, RoleGuard)
  @Roles(UserRole.ADMIN)
  @Get('count-status')
  countTicketByStatus() {
    return this.ticketService.countTicketByStatus();
  }

  @UseGuards(AuthGuard, RoleGuard)
  @Roles(UserRole.ADMIN, UserRole.SELLER, UserRole.DRIVER, UserRole.PASSENGER)
  @Get('code/:code')
  findByCode(
    @Param('code', ParseUUIDPipe) code: string,
    @CurrentUserId() userId: number,
    @CurrentUserRole() role: UserRole,
  ) {
    return this.ticketService.findByCode(code, userId, role);
  }

  @UseGuards(AuthGuard, RoleGuard)
  @Roles(UserRole.ADMIN, UserRole.SELLER)
  @Get('sold-by/:sellerId')
  findSoldBy(
    @Param('sellerId', ParseIntPipe) sellerId: number,
    @Query() query: FindTicketsQueryDto,
    @CurrentUserId() userId: number,
    @CurrentUserRole() role: UserRole,
  ) {
    return this.ticketService.findSoldBy(sellerId, query, { id: userId, role });
  }

  @UseGuards(AuthGuard, RoleGuard)
  @Roles(UserRole.ADMIN, UserRole.SELLER, UserRole.DRIVER, UserRole.PASSENGER)
  @Get(':id')
  findById(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUserId() userId: number,
    @CurrentUserRole() role: UserRole,
  ) {
    return this.ticketService.findById(id, userId, role);
  }

  @UseGuards(AuthGuard, RoleGuard)
  @Roles(UserRole.ADMIN, UserRole.SELLER, UserRole.PASSENGER)
  @Header('Cache-Control', 'private, no-store')
  @Get(':id/pdf')
  async pdf(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUserId() userId: number,
    @CurrentUserRole() role: UserRole,
  ) {
    const { buffer, filename } = await this.ticketService.generatePdf(id, { id: userId, role });
    return new StreamableFile(buffer, {
      type: 'application/pdf',
      disposition: `inline; filename="${filename}"`,
    });
  }

  @UseGuards(AuthGuard, RoleGuard)
  @Roles(UserRole.ADMIN, UserRole.SELLER)
  @Patch(':id/reassign')
  reassign(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ReassignTicketDto,
    @CurrentUserId() userId: number,
    @CurrentUserRole() role: UserRole,
  ) {
    return this.ticketService.reassignTicket(id, dto, { id: userId, role });
  }

  @UseGuards(AuthGuard, RoleGuard)
  @Roles(UserRole.ADMIN, UserRole.OPERATOR, UserRole.DRIVER)
  @Post('board')
  board(
    @Body() dto: BoardPassengerDto,
    @CurrentUserId() userId: number,
    @CurrentUserRole() role: UserRole,
  ) {
    return this.ticketService.boardPassenger(dto, { id: userId, role });
  }

  @UseGuards(AuthGuard, RoleGuard)
  @Roles(UserRole.ADMIN, UserRole.SELLER, UserRole.PASSENGER)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post(':id/send-email')
  sendTicketByEmail(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: SendTicketByEmailDto,
    @CurrentUserId() userId: number,
    @CurrentUserRole() role: UserRole,
  ) {
    return this.ticketService.sendTicketByEmail(id, dto, { id: userId, role });
  }
}
