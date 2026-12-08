import { Transform, Type } from 'class-transformer';
import {
  IsEmail,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Length,
  Matches,
  MaxLength,
  Min,
} from 'class-validator';

export class CreatePassengerDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'userId debe ser un número entero' })
  @Min(1, { message: 'userId debe ser mayor de cero' })
  userId?: number;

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

  @IsOptional()
  @Type(() => String)
  @Transform(({ value }) => value?.trim())
  @IsString({ message: 'El email debe ser una cadena de texto' })
  @IsEmail({}, { message: 'El formato del email no es válido' })
  email?: string;

  @IsOptional()
  @Type(() => String)
  @Transform(({ value }) => value?.trim())
  @IsString({ message: 'El teléfono debe ser una cadena de texto' })
  @IsNotEmpty({ message: 'El teléfono no debe estar vacío si se envía' })
  @Matches(/^09\d{8}$/, { message: 'El teléfono debe tener 10 dígitos y comenzar con 09' })
  phone?: string;
}
