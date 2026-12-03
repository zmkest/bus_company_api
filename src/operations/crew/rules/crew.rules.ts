import { BadRequestException } from '@nestjs/common';
import { CrewPosition } from '../../../generated/prisma/enums.js';

/**
 * Verifica la estructura de una cédula ecuatoriana (la licencia usa el mismo número).
 *
 * Exige 10 dígitos, provincia 01-24 o 30, tercer dígito 0-5 y dígito
 * verificador correcto (módulo 10).
 *
 * @returns `true` si la estructura es válida.
 */
function isValidEcuadorianId(id: string): boolean {
  if (!/^\d{10}$/.test(id)) return false;

  const province = Number(id.slice(0, 2));
  if (!((province >= 1 && province <= 24) || province === 30)) return false;

  if (Number(id[2]) > 5) return false;

  const sum = id
    .slice(0, 9)
    .split('')
    .reduce((total, char, i) => {
      let value = Number(char) * (i % 2 === 0 ? 2 : 1);
      if (value > 9) value -= 9;
      return total + value;
    }, 0);

  return (10 - (sum % 10)) % 10 === Number(id[9]);
}

/**
 * Valida la licencia de un miembro de la tripulación. Solo aplica al rol `DRIVER`.
 *
 * Reglas, en orden: número y fecha obligatorios, fecha válida, licencia no
 * vencida (vale todo el día de su vencimiento) y número con estructura de
 * cédula ecuatoriana (ver {@link isValidEcuadorianId}).
 *
 * @remarks
 * Valida la estructura del número, no su existencia ni titularidad
 * (no consulta ANT / Registro Civil).
 *
 * @throws {BadRequestException} Si falta algún dato, la fecha es inválida,
 * la licencia está vencida o el número es inválido.
 */
export function validateLicense({
  role,
  licenseNumber,
  licenseExpiresAt,
}: {
  role: CrewPosition;
  licenseNumber: string | null;
  licenseExpiresAt?: Date | null;
}) {
  if (role !== CrewPosition.DRIVER) {
    return;
  }

  const number = licenseNumber?.trim();

  if (!number || !licenseExpiresAt) {
    throw new BadRequestException(
      'Los conductores deben tener un número de licencia y una fecha de vencimiento',
    );
  }

  const expiresAt = new Date(licenseExpiresAt);
  if (Number.isNaN(expiresAt.getTime())) {
    throw new BadRequestException('Fecha de vencimiento de licencia inválida');
  }

  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);

  if (expiresAt < startOfToday) {
    throw new BadRequestException(
      'La fecha de vencimiento de la licencia no puede ser anterior a hoy',
    );
  }

  if (!isValidEcuadorianId(number)) {
    throw new BadRequestException('Número de licencia inválido');
  }
}
