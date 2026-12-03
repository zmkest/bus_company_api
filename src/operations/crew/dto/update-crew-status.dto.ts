import { IsEnum, IsNotEmpty } from 'class-validator';
import { CrewStatus } from '../../../generated/prisma/enums.js';
import { Transform } from 'class-transformer';
import { toUpper } from '../../../buses/common/utils/string.util.js';

export class UpdateStatusCrewDto {
  @Transform(toUpper)
  @IsNotEmpty({ message: 'Status es requerido' })
  @IsEnum(CrewStatus, { message: 'Status inválido' })
  status: CrewStatus;
}
