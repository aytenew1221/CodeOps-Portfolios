import { UserRole } from './user-role.enum';

export interface User {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  /** Argon2 hash of the current refresh token; raw tokens are never persisted. */
  refreshHash?: string | null;
  role: UserRole;
  isActive: boolean;
  createdAt: string;
}

export interface UsersFile {
  users: User[];
}
