import { Type } from 'class-transformer';
import { ArrayNotEmpty, ArrayUnique, IsArray, IsInt, Min } from 'class-validator';

export class AssignCrewToTripDto {
  @Type(() => Number)
  @IsInt({ message: 'El id del viaje debe ser un número entero' })
  @Min(1, { message: 'El id del viaje debe ser mayor a 0' })
  tripId: number;

  @Type(() => Array)
  @ArrayNotEmpty({ message: 'Los identificadores no deben ser vacios' })
  @ArrayUnique({ message: 'No deben tener identificadores duplicados' })
  @IsArray({ message: 'El id de los miembros debe enviarse como un arreglo numerico' })
  @IsInt({ each: true })
  @Min(1, { each: true })
  crewMemberIds: number[];
}
