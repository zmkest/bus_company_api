import { Transform, Type } from 'class-transformer';
import {
  IsDate,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsPositive,
  IsString,
  MaxLength,
} from 'class-validator';
import { CrewPosition } from '../../../generated/prisma/enums.js';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class CreateCrewMemberDto {
  @Transform(trim)
  @IsString({ message: 'document debe ser un texto' })
  @IsNotEmpty({ message: 'document es obligatorio' })
  @MaxLength(20, { message: 'document no puede tener más de 20 caracteres' })
  document: string;

  @Transform(trim)
  @IsString({ message: 'name debe ser un texto' })
  @IsNotEmpty({ message: 'name es obligatorio' })
  name: string;

  @IsEnum(CrewPosition, { message: 'position debe ser DRIVER o ASSISTANT' })
  position: CrewPosition;

  @IsOptional()
  @Transform(trim)
  @IsString({ message: 'licenseNumber debe ser un texto' })
  @IsNotEmpty({ message: 'licenseNumber no puede estar vacío' })
  licenseNumber?: string;

  @IsOptional()
  @Type(() => Date)
  @IsDate({ message: 'licenseExpiresAt no es una fecha válida' })
  licenseExpiresAt?: Date;

  @IsOptional()
  @IsInt({ message: 'userId debe ser un número entero' })
  @IsPositive({ message: 'userId debe ser mayor a 0' })
  userId?: number;
}
