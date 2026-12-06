import { randomUUID } from 'node:crypto';
import {
  Injectable,
  UnauthorizedException,
  ConflictException,
  InternalServerErrorException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as argon2 from 'argon2';
import * as bcrypt from 'bcryptjs';

import { UsersService } from '../users/users.service';
import { User } from '../users/user.interface';
import { UserRole } from '../users/user-role.enum';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import { BootstrapAdminDto } from './dto/bootstrap-admin.dto';

const JWT_ALGORITHM = 'HS256';
const ACCESS_TOKEN_TTL = '15m';
const REFRESH_TOKEN_TTL = '7d';

@Injectable()
export class AuthService {
  constructor(
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService,
  ) {}

  private getSecret(name: 'JWT_ACCESS_SECRET' | 'JWT_REFRESH_SECRET'): string {
    const value = process.env[name];

    if (!value || value.length < 32) {
      throw new InternalServerErrorException(
        `${name} must be configured with at least 32 characters`,
      );
    }

    return value;
  }

  private safeUser(user: User) {
    const { passwordHash, refreshHash, ...safe } = user;
    return safe;
  }

  private async issueTokenPair(user: User) {
    const accessSecret = this.getSecret('JWT_ACCESS_SECRET');
    const refreshSecret = this.getSecret('JWT_REFRESH_SECRET');

    const [accessToken, refreshToken] = await Promise.all([
      this.jwtService.signAsync(
        {
          sub: user.id,
          email: user.email,
          roles: [user.role],
        },
        {
          secret: accessSecret,
          algorithm: JWT_ALGORITHM,
          expiresIn: ACCESS_TOKEN_TTL,
        },
      ),
      this.jwtService.signAsync(
        { sub: user.id, jti: randomUUID() },
        {
          secret: refreshSecret,
          algorithm: JWT_ALGORITHM,
          expiresIn: REFRESH_TOKEN_TTL,
        },
      ),
    ]);

    return { accessToken, refreshToken };
  }

  async register(dto: RegisterDto) {
    const passwordHash = await argon2.hash(dto.password, {
      type: argon2.argon2id,
    });

    const user = await this.usersService.createUser(
      dto.name.trim(),
      dto.email.trim().toLowerCase(),
      passwordHash,
      UserRole.STUDENT,
    );

    return {
      message: 'Student account created successfully',
      user: this.safeUser(user),
    };
  }

  async bootstrapAdmin(dto: BootstrapAdminDto) {
    const expectedKey = process.env.ADMIN_SETUP_KEY;

    if (!expectedKey || dto.setupKey !== expectedKey) {
      throw new UnauthorizedException('Invalid administrator setup key');
    }

    const passwordHash = await argon2.hash(dto.password, {
      type: argon2.argon2id,
    });

    const user = await this.usersService.createFirstAdmin(
      dto.name.trim(),
      dto.email.trim().toLowerCase(),
      passwordHash,
    );

    return {
      message: 'Administrator account created successfully',
      user: this.safeUser(user),
    };
  }

  async createStaff(dto: RegisterDto) {
    const passwordHash = await argon2.hash(dto.password, {
      type: argon2.argon2id,
    });

    const user = await this.usersService.createUser(
      dto.name.trim(),
      dto.email.trim().toLowerCase(),
      passwordHash,
      UserRole.STAFF,
    );

    return {
      message: 'Staff account created successfully',
      user: this.safeUser(user),
    };
  }

  async createOrganizer(dto: RegisterDto) {
    const passwordHash = await argon2.hash(dto.password, {
      type: argon2.argon2id,
    });

    const user = await this.usersService.createUser(
      dto.name.trim(),
      dto.email.trim().toLowerCase(),
      passwordHash,
      UserRole.ORGANIZER,
    );

    return {
      message: 'Organizer account created successfully',
      user: this.safeUser(user),
    };
  }

  async login(dto: LoginDto) {
    const user = await this.usersService.findByEmail(
      dto.email.trim().toLowerCase(),
    );

    if (!user || !user.isActive) {
      throw new UnauthorizedException('Invalid email or password');
    }

    let passwordIsValid = false;

    if (user.passwordHash.startsWith('$argon2')) {
      passwordIsValid = await argon2
        .verify(user.passwordHash, dto.password)
        .catch(() => false);
    } else if (/^\$2[aby]\$/.test(user.passwordHash)) {
      // Backward-compatible one-time migration for accounts created before
      // Day 61. Successful legacy login immediately upgrades the stored hash.
      passwordIsValid = await bcrypt.compare(dto.password, user.passwordHash);
      if (passwordIsValid) {
        const upgradedHash = await argon2.hash(dto.password, {
          type: argon2.argon2id,
        });
        await this.usersService.updatePasswordHash(user.id, upgradedHash);
        user.passwordHash = upgradedHash;
      }
    }

    if (!passwordIsValid) {
      throw new UnauthorizedException('Invalid email or password');
    }

    const tokens = await this.issueTokenPair(user);
    const refreshHash = await argon2.hash(tokens.refreshToken, {
      type: argon2.argon2id,
    });

    await this.usersService.updateRefreshHash(user.id, refreshHash);

    return {
      message: 'Login successful',
      ...tokens,
      tokenType: 'Bearer',
      user: this.safeUser(user),
    };
  }

  async refresh(refreshToken: string) {
    const refreshSecret = this.getSecret('JWT_REFRESH_SECRET');

    let payload: { sub?: string };

    try {
      payload = await this.jwtService.verifyAsync(refreshToken, {
        secret: refreshSecret,
        algorithms: [JWT_ALGORITHM],
      });
    } catch {
      throw new UnauthorizedException('Invalid or expired refresh token');
    }

    if (typeof payload.sub !== 'string') {
      throw new UnauthorizedException('Invalid refresh token');
    }

    const user = await this.usersService.findById(payload.sub);

    if (!user || !user.isActive || !user.refreshHash) {
      throw new UnauthorizedException('Invalid or expired refresh token');
    }

    const matches = await argon2
      .verify(user.refreshHash, refreshToken)
      .catch(() => false);

    if (!matches) {
      throw new UnauthorizedException('Invalid or expired refresh token');
    }

    const tokens = await this.issueTokenPair(user);
    const nextHash = await argon2.hash(tokens.refreshToken, {
      type: argon2.argon2id,
    });

    const rotated = await this.usersService.rotateRefreshHash(
      user.id,
      user.refreshHash,
      nextHash,
    );

    if (!rotated) {
      throw new UnauthorizedException('Refresh token has already been used');
    }

    return {
      message: 'Token refreshed successfully',
      ...tokens,
      tokenType: 'Bearer',
    };
  }

  async logout(userId: string) {
    try {
      await this.usersService.clearRefreshHash(userId);
    } catch {
      throw new ConflictException('Unable to end the authentication session');
    }

    return {
      message: 'Logged out successfully. Existing access tokens remain valid until expiry.',
    };
  }

  async getCurrentUser(userId: string) {
    const user = await this.usersService.findById(userId);

    if (!user || !user.isActive) {
      throw new UnauthorizedException('User account is unavailable');
    }

    return { user: this.safeUser(user) };
  }
}

