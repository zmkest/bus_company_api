import { Transform, Type } from 'class-transformer';
import {
  IsInt,
  IsNotEmpty,
  IsPositive,
  IsString,
  Length,
  Matches,
  MaxLength,
} from 'class-validator';

export class ReserveSeatDto {
  @Type(() => Number)
  @IsInt()
  @IsPositive()
  tripId: number;

  @Type(() => Number)
  @IsInt()
  @IsPositive()
  seatId: number;

  @Transform(({ value }) => value?.trim())
  @IsString({ message: 'El documento debe ser una cadena de texto' })
  @IsNotEmpty({ message: 'El documento no debe estar vacío' })
  @Length(10, 10, { message: 'El número de documento debe tener exactamente 10 caracteres' })
  @Matches(/^\d+$/, { message: 'El número de documento solo debe contener dígitos' })
  document: string;

  @Transform(({ value }) => value?.trim())
  @IsString({ message: 'El nombre debe ser una cadena de texto' })
  @IsNotEmpty({ message: 'El nombre no debe estar vacío' })
  @MaxLength(250, { message: 'El nombre sobrepasa los 250 caracteres permitidos' })
  name: string;
}
