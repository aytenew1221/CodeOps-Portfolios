import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Param,
  Query,
  Body,
  Req,
  NotFoundException,
  BadRequestException,
  ParseIntPipe,
  UseGuards,
  UseInterceptors,
  UploadedFile,
  Res,
} from '@nestjs/common';

import { EventsService } from './events.service';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';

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
  @Roles(UserRole.ADMIN, UserRole.ORGANIZER, UserRole.STAFF)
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
  @Roles(UserRole.ADMIN, UserRole.ORGANIZER, UserRole.STAFF)
  findAllForStaff(
    @Query() query: FindEventsQueryDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.eventsService.findAllForStaff(query, request.user);
  }

  // ADMIN or the owning STAFF organizer can view sessions for published and draft events.
  @Get('manage/:id/sessions')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.ORGANIZER, UserRole.STAFF)
  findSessionsForStaff(
    @Param('id') id: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.eventsService.findSessions(id, request.user);
  }

  // Draft or published event details for its owner or an administrator.
  @Get('manage/:id')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.ORGANIZER, UserRole.STAFF)
  findOneForStaff(
    @Param('id') id: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.eventsService.findOneForManagement(id, request.user);
  }

  @Get('manage/:id/sessions/:sessionId')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.ORGANIZER, UserRole.STAFF)
  findSessionForStaff(
    @Param('id') id: string,
    @Param('sessionId') sessionId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.eventsService.findSession(id, sessionId, request.user);
  }
  // Optional extra: memory-backed upload means authorization runs before disk writes.
  @Post(':id/poster')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.ORGANIZER, UserRole.STAFF)
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 5 * 1024 * 1024, files: 1 },
    }),
  )
  uploadPoster(
    @Param('id') id: string,
    @UploadedFile() file: { buffer: Buffer; size: number; mimetype?: string },
    @Req() request: AuthenticatedRequest,
  ) {
    if (!file) {
      throw new BadRequestException('A valid poster file is required');
    }
    return this.eventsService.uploadPoster(id, file, request.user);
  }

  // Public posters are available only after the event is published.
  @Public()
  @Get(':id/poster')
  async getPublicPoster(@Param('id') id: string, @Res() response: Response) {
    const poster = await this.eventsService.getPublicPoster(id);
    response.setHeader('Content-Type', poster.contentType);
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('Cache-Control', 'public, max-age=300');
    response.send(poster.buffer);
  }

  // Draft posters are private to the owning organizer and administrators.
  @Get('manage/:id/poster')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.ORGANIZER, UserRole.STAFF)
  async getManagedPoster(
    @Param('id') id: string,
    @Req() request: AuthenticatedRequest,
    @Res() response: Response,
  ) {
    const poster = await this.eventsService.getManagedPoster(id, request.user);
    response.setHeader('Content-Type', poster.contentType);
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('Cache-Control', 'private, no-store');
    response.send(poster.buffer);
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
  @Roles(UserRole.ADMIN, UserRole.ORGANIZER, UserRole.STAFF)
  createSession(
    @Param('id') id: string,
    @Body() dto: CreateSessionDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.eventsService.createSession(id, dto, request.user);
  }

  // ADMIN or the owning STAFF organizer can update sessions.
  @Patch(':id/sessions/:sessionId')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.ORGANIZER, UserRole.STAFF)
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
  @Roles(UserRole.ADMIN, UserRole.ORGANIZER, UserRole.STAFF)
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
  @Roles(UserRole.ADMIN, UserRole.ORGANIZER, UserRole.STAFF)
  remove(@Param('id') id: string, @Req() request: AuthenticatedRequest) {
    return this.eventsService.remove(id, request.user);
  }

  // ADMIN or the owning STAFF organizer can update events.
  @Patch(':id')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.ORGANIZER, UserRole.STAFF)
  update(
    @Param('id') id: string,
    @Body() dto: UpdateEventDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.eventsService.update(id, dto, request.user);
  }
}
