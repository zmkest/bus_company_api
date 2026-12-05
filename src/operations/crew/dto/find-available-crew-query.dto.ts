import { IsEnum, IsIn, IsOptional } from 'class-validator';
import { PaginationQueryDto } from '../../../common/dtos/pagination-query.dto.js';
import { QueryDateRangeDto } from '../../../common/dtos/query-date-range.dto.js';
import { IntersectionType } from '@nestjs/mapped-types';
import { CrewPosition } from '../../../generated/prisma/enums.js';
import { Transform } from 'class-transformer';
import { toUpper } from '../../../buses/common/utils/string.util.js';

const FIND_AVAILABLE_CREW_MEMBERS_SORT_FIELDS = ['document', 'position', 'createdAt'] as const;
export class FindAvailableCrewMembersQueryDto extends IntersectionType(
  QueryDateRangeDto,
  PaginationQueryDto,
) {
  @IsOptional()
  @Transform(toUpper)
  @IsEnum(CrewPosition, {
    message: `position debe ser uno de los siguientes valores: ${Object.values(CrewPosition).join(', ')}`,
  })
  position?: CrewPosition;

  @IsOptional()
  @IsIn(['asc', 'desc'], { message: 'order debe ser asc o desc' })
  order: 'asc' | 'desc' = 'asc';

  @IsOptional()
  @IsIn(FIND_AVAILABLE_CREW_MEMBERS_SORT_FIELDS, {
    message: `sortBy debe ser uno de los siguientes valores: ${FIND_AVAILABLE_CREW_MEMBERS_SORT_FIELDS.join(', ')}`,
  })
  sortBy: (typeof FIND_AVAILABLE_CREW_MEMBERS_SORT_FIELDS)[number] = 'createdAt';
}
