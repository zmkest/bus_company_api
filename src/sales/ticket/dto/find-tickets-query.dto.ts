import { Type } from 'class-transformer';
import { IsEnum, IsIn, IsInt, IsOptional, IsPositive } from 'class-validator';
import { PaginationQueryDto } from '../../../common/dtos/pagination-query.dto.js';
import { QueryDateRangeDto } from '../../../common/dtos/query-date-range.dto.js';
import { TicketStatus } from '../../../generated/prisma/enums.js';
import { IntersectionType, PartialType } from '@nestjs/mapped-types';

export enum TicketSortBy {
  CREATED_AT = 'createdAt',
  PRICE = 'price',
  STATUS = 'status',
  EXPIRES_AT = 'expiresAt',
}

export class FindTicketsQueryDto extends IntersectionType(
  PartialType(QueryDateRangeDto),
  PaginationQueryDto,
) {
  @IsOptional()
  @IsEnum(TicketSortBy)
  sortBy: TicketSortBy = TicketSortBy.CREATED_AT;

  @IsOptional()
  @IsIn(['asc', 'desc'])
  order: 'asc' | 'desc' = 'desc';

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @IsPositive()
  tripId?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @IsPositive()
  passengerId?: number;

  @IsOptional()
  @IsEnum(TicketStatus)
  status?: TicketStatus;
}
