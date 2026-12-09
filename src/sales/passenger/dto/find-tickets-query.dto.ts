import { IsEnum, IsIn, IsOptional } from 'class-validator';
import { PaginationQueryDto } from '../../../common/dtos/pagination-query.dto.js';
import { TicketStatus } from '../../../generated/prisma/enums.js';
import { Transform } from 'class-transformer';
import { toUpper } from '../../../buses/common/utils/string.util.js';

const VALID_TICKET_FILEDS = ['createdAt', 'price', 'expiresAt'];
export class FindTicketsQueryDto extends PaginationQueryDto {
  @IsOptional()
  @Transform(({ value }) => value?.trim())
  @Transform(toUpper)
  @IsEnum(TicketStatus, { message: 'El status no es válido' })
  status: TicketStatus;

  @IsOptional()
  @IsIn(VALID_TICKET_FILEDS)
  sortBy: (typeof VALID_TICKET_FILEDS)[number] = 'createdAt';

  @IsOptional()
  @IsIn(['asc', 'desc'], { message: 'El orden debe ser asc o desc' })
  order: 'asc' | 'desc' = 'desc';
}
