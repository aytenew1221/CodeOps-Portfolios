import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { UsersService } from '../users/users.service';
import { MailService } from '../mail/mail.service';

@Injectable()
export class AuthService {
  constructor(private users: UsersService, private jwt: JwtService, private mail: MailService) {}
  async register(input: { name: string; email: string; password: string }) {
    const user = await this.users.create({ ...input, role: 'user' });
    try { await this.mail.sendWelcomeEmail(user.email, user.name); } catch { /* Mail failures must not undo registration. */ }
    return { id: user.id, name: user.name, email: user.email };
  }
  async login(input: { email: string; password: string }) {
    const user = this.users.findByEmail(input.email);
    if (!user || !(await bcrypt.compare(input.password, user.passwordHash))) throw new UnauthorizedException('Invalid email or password');
    const access_token = await this.jwt.signAsync({ sub: user.id, email: user.email, role: user.role });
    return { access_token, token_type: 'Bearer', expires_in: process.env.JWT_EXPIRES_IN ?? '15m' };
  }
}
