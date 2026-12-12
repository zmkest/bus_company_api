import { Transform, Type } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsPositive,
  IsString,
  Length,
  Matches,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import { PaymentMethod } from '../../../generated/prisma/enums.js';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class SellTicketDto {
  @Type(() => Number)
  @IsInt()
  @IsPositive()
  tripId: number;

  @Type(() => Number)
  @IsInt()
  @IsPositive()
  seatId: number;

  @Transform(trim)
  @IsString({ message: 'El documento debe ser una cadena de texto' })
  @IsNotEmpty({ message: 'El documento no debe estar vacío' })
  @Length(10, 10, { message: 'El número de documento debe tener exactamente 10 caracteres' })
  @Matches(/^\d+$/, { message: 'El número de documento solo debe contener dígitos' })
  document: string;

  @Transform(trim)
  @IsString({ message: 'El nombre debe ser una cadena de texto' })
  @IsNotEmpty({ message: 'El nombre no debe estar vacío' })
  @MaxLength(250, { message: 'El nombre sobrepasa los 250 caracteres permitidos' })
  name: string;

  // CASH | CARD | TRANSFER
  @IsEnum(PaymentMethod)
  method: PaymentMethod;

  // Comprobante del cobro:
  //  - CARD: numero de voucher / aprobacion del datafono
  //  - TRANSFER: numero de comprobante de la transferencia
  //  - CASH: no se usa (si llega, el service lo ignora)
  @ValidateIf((o) => o.method !== PaymentMethod.CASH)
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  reference?: string;
}
