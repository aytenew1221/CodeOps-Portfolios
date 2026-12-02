import { ConflictException, Injectable, NotFoundException, OnModuleInit } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { randomUUID } from 'node:crypto';
import { Role, SafeUser, UserRecord } from './user.interface';

@Injectable()
export class UsersService implements OnModuleInit {
  private users: UserRecord[] = [];
  async onModuleInit() {
    const email = process.env.STAFF_SEED_EMAIL?.trim().toLowerCase();
    const password = process.env.STAFF_SEED_PASSWORD;
    if (email && password && !this.findByEmail(email)) {
      this.users.push({ id: randomUUID(), name: 'Seeded Staff', email, passwordHash: await bcrypt.hash(password, 12), role: 'staff', createdAt: new Date().toISOString() });
      console.log(`Seeded staff account: ${email}`);
    }
  }
  findByEmail(email: string): UserRecord | undefined { return this.users.find(u => u.email === email.trim().toLowerCase()); }
  findById(id: string): UserRecord | undefined { return this.users.find(u => u.id === id); }
  async create(data: { name: string; email: string; password: string; role?: Role }): Promise<SafeUser> {
    const email = data.email.trim().toLowerCase();
    if (this.findByEmail(email)) throw new ConflictException('Email already registered');
    const user: UserRecord = { id: randomUUID(), name: data.name.trim(), email, passwordHash: await bcrypt.hash(data.password, 12), role: data.role ?? 'user', createdAt: new Date().toISOString() };
    this.users.push(user); return this.toSafe(user);
  }
  toSafe(user: UserRecord): SafeUser { const { passwordHash: _passwordHash, ...safe } = user; return { ...safe }; }
  getProfile(id: string): SafeUser { const user = this.findById(id); if (!user) throw new NotFoundException('User not found'); return this.toSafe(user); }
  list(): SafeUser[] { return this.users.map(user => this.toSafe(user)); }
}
