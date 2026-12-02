import {
  Controller,
  Get,
  Post,
  Put,
  Patch,
  Delete,
  Param,
  Query,
  Body,
  Req,
  NotFoundException,
  ParseIntPipe,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';

import { EventsService } from './events.service';

import { FindEventsQueryDto } from './dto/find-events-query.dto';
import { CreateEventDto } from './dto/create-event.dto';
import { UpdateEventDto } from './dto/update-event.dto';
import { CreateSessionDto } from './dto/create-session.dto';
import { UpdateSessionDto } from './dto/update-session.dto';

import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { UserRole } from '../users/user-role.enum';

import { TimingInterceptor } from '../common/interceptors/timing.interceptor';
import { Public } from '../common/decorators/public.decorator';

interface AuthenticatedRequest {
  user: {
    id: string;
    role: UserRole;
  };
}

@Controller('events')
@UseInterceptors(TimingInterceptor)
export class EventsController {
  constructor(private readonly eventsService: EventsService) {}

  // Module 4: ParseIntPipe demonstration.
  @Public()
  @Get('example')
  findPage(@Query('page', ParseIntPipe) page: number) {
    return {
      page,
      message: 'Page received successfully',
    };
  }

  // STAFF and ADMIN can create events.
  @Post()
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.STAFF)
  create(@Body() dto: CreateEventDto, @Req() request: AuthenticatedRequest) {
    return this.eventsService.create(dto, request.user);
  }

  // Public browsing: only published events are returned.
  @Public()
  @Get()
  findAll(@Query() query: FindEventsQueryDto) {
    return this.eventsService.findAll(query);
  }

  // ADMIN can view all events; STAFF can view only their own, including drafts.
  @Get('manage')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.STAFF)
  findAllForStaff(
    @Query() query: FindEventsQueryDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.eventsService.findAllForStaff(query, request.user);
  }

  // ADMIN or the owning STAFF organizer can view sessions for published and draft events.
  @Get('manage/:id/sessions')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.STAFF)
  findSessionsForStaff(
    @Param('id') id: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.eventsService.findSessions(id, request.user);
  }

  // Draft or published event details for its owner or an administrator.
  @Get('manage/:id')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.STAFF)
  findOneForStaff(
    @Param('id') id: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.eventsService.findOneForManagement(id, request.user);
  }

  @Get('manage/:id/sessions/:sessionId')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.STAFF)
  findSessionForStaff(
    @Param('id') id: string,
    @Param('sessionId') sessionId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.eventsService.findSession(id, sessionId, request.user);
  }
  // Only ADMIN can publish an event.
  @Patch(':id/publish')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN)
  publish(@Param('id') id: string) {
    return this.eventsService.setPublished(id, true);
  }

  // Only ADMIN can unpublish an event.
  @Patch(':id/unpublish')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN)
  unpublish(@Param('id') id: string) {
    return this.eventsService.setPublished(id, false);
  }
  // Public: published event details only.
  @Public()
  @Get(':id')
  async findOne(@Param('id') id: string) {
    const event = await this.eventsService.findOne(id);

    if (!event.isPublished) {
      throw new NotFoundException('Event not found');
    }

    return event;
  }

  // Public: sessions of published events only.
  @Public()
  @Get(':id/sessions')
  async findSessions(@Param('id') id: string) {
    const event = await this.eventsService.findOne(id);

    if (!event.isPublished) {
      throw new NotFoundException('Event not found');
    }

    return this.eventsService.findSessions(id);
  }

  // Public: individual sessions of published events only.
  @Public()
  @Get(':id/sessions/:sessionId')
  async findSession(
    @Param('id') id: string,
    @Param('sessionId') sessionId: string,
  ) {
    const event = await this.eventsService.findOne(id);

    if (!event.isPublished) {
      throw new NotFoundException('Event not found');
    }

    return this.eventsService.findSession(id, sessionId);
  }

  // ADMIN or the owning STAFF organizer can create sessions.
  @Post(':id/sessions')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.STAFF)
  createSession(
    @Param('id') id: string,
    @Body() dto: CreateSessionDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.eventsService.createSession(id, dto, request.user);
  }

  // ADMIN or the owning STAFF organizer can update sessions.
  @Put(':id/sessions/:sessionId')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.STAFF)
  updateSession(
    @Param('id') id: string,
    @Param('sessionId') sessionId: string,
    @Body() dto: UpdateSessionDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.eventsService.updateSession(id, sessionId, dto, request.user);
  }

  // ADMIN or the owning STAFF organizer can delete sessions.
  @Delete(':id/sessions/:sessionId')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.STAFF)
  removeSession(
    @Param('id') id: string,
    @Param('sessionId') sessionId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.eventsService.removeSession(id, sessionId, request.user);
  }

  // ADMIN or the owning STAFF organizer can delete an event.
  @Delete(':id')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.STAFF)
  remove(@Param('id') id: string, @Req() request: AuthenticatedRequest) {
    return this.eventsService.remove(id, request.user);
  }

  // ADMIN or the owning STAFF organizer can update events.
  @Put(':id')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.STAFF)
  update(
    @Param('id') id: string,
    @Body() dto: UpdateEventDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.eventsService.update(id, dto, request.user);
  }
}
