export type Role = 'user' | 'staff';
export interface UserRecord { id: string; name: string; email: string; passwordHash: string; role: Role; createdAt: string; }
export type SafeUser = Omit<UserRecord, 'passwordHash'>;
