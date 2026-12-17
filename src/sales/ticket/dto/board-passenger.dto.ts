import { Type } from 'class-transformer';
import { IsInt, IsPositive, IsUUID } from 'class-validator';

export class BoardPassengerDto {
  @IsUUID()
  code: string;

  @Type(() => Number)
  @IsInt()
  @IsPositive()
  tripId: number;
}
