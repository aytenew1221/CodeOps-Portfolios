import { Body, Controller, Get, Post, Req, UseGuards } from '@nestjs/common';

import { AuthService } from './auth.service';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import { RefreshDto } from './dto/refresh.dto';
import { BootstrapAdminDto } from './dto/bootstrap-admin.dto';

import { RolesGuard } from '../common/guards/roles.guard';
import { Public } from '../common/decorators/public.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { UserRole } from '../users/user-role.enum';

interface AuthenticatedRequest {
  user: {
    id: string;
    sub: string;
    email: string;
    role: UserRole;
    roles: UserRole[];
  };
}

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Public()
  @Post('register')
  register(@Body() dto: RegisterDto) {
    return this.authService.register(dto);
  }

  @Public()
  @Post('login')
  login(@Body() dto: LoginDto) {
    return this.authService.login(dto);
  }

  @Public()
  @Post('refresh')
  refresh(@Body() dto: RefreshDto) {
    return this.authService.refresh(dto.refreshToken);
  }

  // One-time bootstrap remains protected by ADMIN_SETUP_KEY so the first
  // administrator can be created before any administrator account exists.
  @Public()
  @Post('bootstrap-admin')
  bootstrapAdmin(@Body() dto: BootstrapAdminDto) {
    return this.authService.bootstrapAdmin(dto);
  }

  @Post('staff')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN)
  createStaff(@Body() dto: RegisterDto) {
    return this.authService.createStaff(dto);
  }

  @Post('organizers')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN)
  createOrganizer(@Body() dto: RegisterDto) {
    return this.authService.createOrganizer(dto);
  }

  @Get('me')
  getMe(@Req() request: AuthenticatedRequest) {
    return this.authService.getCurrentUser(request.user.id);
  }

  @Post('logout')
  logout(@Req() request: AuthenticatedRequest) {
    return this.authService.logout(request.user.id);
  }
}
