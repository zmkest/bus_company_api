import { Transform } from 'class-transformer';
import { IsEnum, IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import { PaginationQueryDto } from '../../../common/dtos/pagination-query.dto.js';
import { CrewPosition, CrewStatus } from '../../../generated/prisma/enums.js';

export const CREW_SORT_FIELDS = ['createdAt', 'name', 'licenseExpiresAt'] as const;

export class FindCrewMembersQueryDto extends PaginationQueryDto {
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MaxLength(100)
  search?: string;

  @IsOptional()
  @IsEnum(CrewPosition, { message: 'position debe ser DRIVER o ASSISTANT' })
  position?: CrewPosition;

  @IsOptional()
  @IsEnum(CrewStatus, { message: 'status debe ser ACTIVE, INACTIVE o SUSPENDED' })
  status?: CrewStatus;

  @IsOptional()
  @IsIn(CREW_SORT_FIELDS)
  sortBy: (typeof CREW_SORT_FIELDS)[number] = 'createdAt';

  @IsOptional()
  @IsIn(['asc', 'desc'])
  order: 'asc' | 'desc' = 'desc';
}
