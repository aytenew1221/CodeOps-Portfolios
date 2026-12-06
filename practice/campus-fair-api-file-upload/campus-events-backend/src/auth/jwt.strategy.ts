import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';

import { UsersService } from '../users/users.service';

interface AccessTokenPayload {
  sub: string;
  email: string;
  roles: string[];
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy, 'jwt') {
  constructor(private readonly usersService: UsersService) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKeyProvider: (_request, _rawJwt, done) => {
        const secret = process.env.JWT_ACCESS_SECRET;
        if (!secret || secret.length < 32) {
          return done(new Error('JWT_ACCESS_SECRET is not configured securely'));
        }
        return done(null, secret);
      },
      algorithms: ['HS256'],
    });
  }

  async validate(payload: AccessTokenPayload) {
    if (
      typeof payload.sub !== 'string' ||
      typeof payload.email !== 'string' ||
      !Array.isArray(payload.roles)
    ) {
      throw new UnauthorizedException('Invalid authentication token');
    }

    const user = await this.usersService.findById(payload.sub);

    if (!user || !user.isActive) {
      throw new UnauthorizedException('User account is inactive or unavailable');
    }

    return {
      id: user.id,
      sub: user.id,
      email: user.email,
      role: user.role,
      roles: [user.role],
    };
  }
}
