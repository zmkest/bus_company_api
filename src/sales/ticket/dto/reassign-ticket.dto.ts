import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsPositive } from 'class-validator';

export class ReassignTicketDto {
  @Type(() => Number)
  @IsInt()
  @IsPositive()
  seatId: number;

  // Solo si se cambia de viaje; si se omite, se queda en el viaje actual
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @IsPositive()
  tripId?: number;
}
