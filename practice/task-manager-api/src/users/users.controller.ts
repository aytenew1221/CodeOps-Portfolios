import { Controller, Get, Req } from '@nestjs/common';
import { UsersService } from './users.service';
@Controller('users')
export class UsersController {
  constructor(private readonly users: UsersService) {}
  @Get('me') me(@Req() req: any) { return this.users.getProfile(req.user.userId); }
}
