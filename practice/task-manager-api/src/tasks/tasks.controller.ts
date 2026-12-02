import { Body, Controller, Delete, Get, Param, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { Roles } from '../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { CreateTaskDto } from './dto/create-task.dto';
import { UpdateTaskDto } from './dto/update-task.dto';
import { TasksService } from './tasks.service';

@Controller('tasks')
@UseGuards(JwtAuthGuard, RolesGuard)
export class TasksController {
  constructor(private tasks: TasksService) {}
  @Post() create(@Req() req: any, @Body() dto: CreateTaskDto) { return this.tasks.create(req.user.userId, dto); }
  @Get('mine') mine(@Req() req: any) { return this.tasks.findForUser(req.user.userId); }
  @Get('all') @Roles('staff') all() { return this.tasks.findAll(); }
  @Get(':id') findOne(@Req() req: any, @Param('id') id: string) { return this.tasks.findOneForUser(id, req.user.userId); }
  @Patch(':id') update(@Req() req: any, @Param('id') id: string, @Body() dto: UpdateTaskDto) { return this.tasks.updateForUser(id, req.user.userId, dto); }
  @Delete(':id') remove(@Req() req: any, @Param('id') id: string) { return this.tasks.deleteForUser(id, req.user.userId); }
}
