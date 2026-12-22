import { UserRole } from '../../generated/prisma/enums.js';

export class AuthUser {
  id: number;
  role: UserRole;
}
