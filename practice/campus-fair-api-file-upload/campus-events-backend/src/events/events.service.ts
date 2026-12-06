import {
  Injectable,
  NotFoundException,
  BadRequestException,
  InternalServerErrorException,
} from '@nestjs/common';
import { readFile, writeFile, mkdir, unlink } from 'node:fs/promises';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';

import { Event, EventSession } from './event.interface';
import { UserRole } from '../users/user-role.enum';
import { CreateEventDto } from './dto/create-event.dto';
import { FindEventsQueryDto } from './dto/find-events-query.dto';
import { UpdateEventDto } from './dto/update-event.dto';
import { CreateSessionDto } from './dto/create-session.dto';
import { UpdateSessionDto } from './dto/update-session.dto';
import { EventPolicy, EventActor } from './event.policy';
export { EventActor } from './event.policy';

interface EventsFile {
  events: Event[];
  sessions: EventSession[];
}

@Injectable()
export class EventsService {
  private readonly filePath = join(process.cwd(), 'data', 'events.json');

  private readonly uploadsDirectory = join(process.cwd(), 'uploads');

  private assertCanManage(event: Event, actor: EventActor): void {
    if (!EventPolicy.canManage(actor, event)) {
      throw new NotFoundException('Event not found');
    }
  }

  private async readData(): Promise<EventsFile> {
    try {
      const content = await readFile(this.filePath, 'utf8');
      const cleanContent = content.replace(/^\uFEFF/, '');

      return JSON.parse(cleanContent) as EventsFile;
    } catch (error) {
      console.error('Could not read events.json:', error);
      throw new InternalServerErrorException('Could not read event data');
    }
  }

  private async writeData(data: EventsFile): Promise<void> {
    try {
      await writeFile(
        this.filePath,
        JSON.stringify(data, null, 2) + '\n',
        'utf8',
      );
    } catch (error) {
      console.error('Could not save events.json:', error);
      throw new InternalServerErrorException('Could not save event data');
    }
  }

  async create(dto: CreateEventDto, actor: EventActor): Promise<Event> {
    const data = await this.readData();
    const eventDate = new Date(dto.eventDate);

    if (Number.isNaN(eventDate.getTime())) {
      throw new BadRequestException('Invalid event date');
    }

    const event: Event = {
      id: `evt-${Date.now()}`,
      title: dto.title,
      description: dto.description,
      location: dto.location,
      eventDate: eventDate.toISOString(),
      category: dto.category,
      isPublished: false,
      organizerId: actor.id,
      ownerId: actor.id,
    };

    data.events.push(event);
    await this.writeData(data);

    return event;
  }

  // Public listing: unpublished events are never returned.
  async findAll(query: FindEventsQueryDto) {
    return this.filterEvents(query, true);
  }

  // ADMIN sees every event; STAFF sees only events they own.
  async findAllForStaff(query: FindEventsQueryDto, actor: EventActor) {
    return this.filterEvents(
      query,
      false,
      actor.role === UserRole.ADMIN ? undefined : actor.id,
    );
  }

  private async filterEvents(
    query: FindEventsQueryDto,
    publishedOnly: boolean,
    ownerId?: string,
  ) {
    const sortBy = query.sortBy ?? 'eventDate';
    const order = query.order ?? 'asc';

    if (!['eventDate', 'title'].includes(sortBy)) {
      throw new BadRequestException('Unsupported sort field');
    }

    if (!['asc', 'desc'].includes(order)) {
      throw new BadRequestException('Order must be asc or desc');
    }

    const page = Number(query.page ?? 1);
    const limit = Number(query.limit ?? 5);

    if (
      !Number.isInteger(page) ||
      page < 1 ||
      !Number.isInteger(limit) ||
      limit < 1 ||
      limit > 100
    ) {
      throw new BadRequestException(
        'Page must be positive and limit must be between 1 and 100',
      );
    }

    const data = await this.readData();

    let filtered = data.events.filter((event) => {
      const publishedMatches = publishedOnly
        ? event.isPublished === true
        : query.isPublished !== undefined
          ? event.isPublished === (query.isPublished === 'true')
          : true;

      const categoryMatches = query.category
        ? event.category.toLowerCase() === query.category.toLowerCase()
        : true;

      const locationMatches = query.location
        ? event.location.toLowerCase().includes(query.location.toLowerCase())
        : true;

      const ownerMatches =
        ownerId === undefined || (event.organizerId ?? event.ownerId) === ownerId;
      return (
        publishedMatches &&
        categoryMatches &&
        locationMatches &&
        ownerMatches
      );
    });

    filtered.sort((a, b) => {
      const comparison =
        sortBy === 'title'
          ? a.title.localeCompare(b.title)
          : new Date(a.eventDate).getTime() - new Date(b.eventDate).getTime();

      return order === 'asc' ? comparison : -comparison;
    });

    const total = filtered.length;
    const startIndex = (page - 1) * limit;
    const items = filtered.slice(startIndex, startIndex + limit);

    return {
      items,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  async findUpcoming(): Promise<Event[]> {
    const data = await this.readData();
    const now = Date.now();

    return data.events
      .filter(
        (event) =>
          event.isPublished === true &&
          new Date(event.eventDate).getTime() >= now,
      )
      .sort(
        (a, b) =>
          new Date(a.eventDate).getTime() - new Date(b.eventDate).getTime(),
      );
  }

  async findOneForManagement(id: string, actor: EventActor): Promise<Event> {
    const event = await this.findOne(id);
    this.assertCanManage(event, actor);
    return event;
  }

  async findOne(id: string): Promise<Event> {
    const data = await this.readData();
    const event = data.events.find((item) => item.id === id);

    if (!event) {
      throw new NotFoundException('Event not found');
    }

    return event;
  }

  async getPublicPoster(id: string): Promise<{ buffer: Buffer; contentType: string }> {
    const event = await this.findOne(id);
    if (!EventPolicy.canView(undefined, event) || !event.posterFile) {
      throw new NotFoundException('Poster not found');
    }
    return this.readPosterFile(event.posterFile);
  }

  async getManagedPoster(
    id: string,
    actor: EventActor,
  ): Promise<{ buffer: Buffer; contentType: string }> {
    const event = await this.findOne(id);
    this.assertCanManage(event, actor);
    if (!event.posterFile) throw new NotFoundException('Poster not found');
    return this.readPosterFile(event.posterFile);
  }

  private async readPosterFile(filename: string): Promise<{ buffer: Buffer; contentType: string }> {
    if (!/^[0-9]+-[a-f0-9-]+\.(jpg|png)$/.test(filename)) {
      throw new NotFoundException('Poster not found');
    }
    try {
      const buffer = await readFile(join(this.uploadsDirectory, filename));
      return {
        buffer,
        contentType: filename.endsWith('.png') ? 'image/png' : 'image/jpeg',
      };
    } catch {
      throw new NotFoundException('Poster not found');
    }
  }

  async uploadPoster(
    id: string,
    file: { buffer: Buffer; size: number; mimetype?: string },
    actor: EventActor,
  ): Promise<{ eventId: string; posterFile: string }> {
    const data = await this.readData();
    const index = data.events.findIndex((event) => event.id === id);
    if (index < 0) throw new NotFoundException('Event not found');

    const event = data.events[index];
    this.assertCanManage(event, actor);

    if (!file?.buffer || file.size > 5 * 1024 * 1024) {
      throw new BadRequestException('A poster image up to 5 MB is required');
    }
    if (!['image/jpeg', 'image/png'].includes(file.mimetype ?? '')) {
      throw new BadRequestException('Only JPEG and PNG images are allowed');
    }

    const isPng =
      file.buffer.length >= 8 &&
      file.buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
    const isJpeg =
      file.buffer.length >= 3 &&
      file.buffer[0] === 0xff &&
      file.buffer[1] === 0xd8 &&
      file.buffer[2] === 0xff;

    if (!isPng && !isJpeg) {
      throw new BadRequestException('Only valid JPEG and PNG images are allowed');
    }

    const extension = isPng ? '.png' : '.jpg';
    const filename = `${Date.now()}-${randomUUID()}${extension}`;
    await mkdir(this.uploadsDirectory, { recursive: true });
    const target = join(this.uploadsDirectory, filename);
    await writeFile(target, file.buffer, { flag: 'wx' });

    const previousPoster = event.posterFile;
    try {
      data.events[index] = { ...event, posterFile: filename };
      await this.writeData(data);
    } catch (error) {
      try { await unlink(target); } catch { /* best-effort cleanup */ }
      throw error;
    }

    if (previousPoster) {
      try { await unlink(join(this.uploadsDirectory, previousPoster)); } catch { /* best-effort cleanup */ }
    }
    return { eventId: id, posterFile: filename };
  }

  async setPublished(id: string, isPublished: boolean): Promise<Event> {
    const data = await this.readData();
    const index = data.events.findIndex((event) => event.id === id);

    if (index === -1) {
      throw new NotFoundException('Event not found');
    }

    const updatedEvent: Event = {
      ...data.events[index],
      isPublished,
    };

    data.events[index] = updatedEvent;
    await this.writeData(data);

    return updatedEvent;
  }
  async remove(id: string, actor: EventActor): Promise<Event> {
    const data = await this.readData();
    const index = data.events.findIndex((event) => event.id === id);

    if (index === -1) {
      throw new NotFoundException('Event not found');
    }

    this.assertCanManage(data.events[index], actor);
    const [deletedEvent] = data.events.splice(index, 1);

    data.sessions = data.sessions.filter((session) => session.eventId !== id);

    await this.writeData(data);
    if (deletedEvent.posterFile) {
      try { await unlink(join(this.uploadsDirectory, deletedEvent.posterFile)); } catch { /* best-effort cleanup */ }
    }

    return deletedEvent;
  }

  async update(
    id: string,
    dto: UpdateEventDto,
    actor: EventActor,
  ): Promise<Event> {
    const data = await this.readData();
    const index = data.events.findIndex((event) => event.id === id);

    if (index === -1) {
      throw new NotFoundException('Event not found');
    }

    const existingEvent = data.events[index];
    this.assertCanManage(existingEvent, actor);
    let eventDate = existingEvent.eventDate;

    if (dto.eventDate !== undefined) {
      const parsedDate = new Date(dto.eventDate);

      if (Number.isNaN(parsedDate.getTime())) {
        throw new BadRequestException('Invalid event date');
      }

      eventDate = parsedDate.toISOString();
    }

    const updatedEvent: Event = {
      ...existingEvent,
      ...dto,
      eventDate,
      // Ownership and publication are controlled by dedicated server routes.
      organizerId: existingEvent.organizerId ?? existingEvent.ownerId,
      ownerId: existingEvent.ownerId ?? existingEvent.organizerId,
      isPublished: existingEvent.isPublished,
    };

    data.events[index] = updatedEvent;
    await this.writeData(data);

    return updatedEvent;
  }

  async findSessions(
    eventId: string,
    actor?: EventActor,
  ): Promise<EventSession[]> {
    const event = await this.findOne(eventId);
    if (actor) this.assertCanManage(event, actor);
    const data = await this.readData();

    return data.sessions
      .filter((session) => session.eventId === eventId)
      .sort(
        (a, b) =>
          new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime(),
      );
  }
  async createSession(
    eventId: string,
    dto: CreateSessionDto,
    actor: EventActor,
  ): Promise<EventSession> {
    const data = await this.readData();

    const parentEvent = data.events.find((event) => event.id === eventId);

    if (!parentEvent) {
      throw new NotFoundException('Event not found');
    }
    this.assertCanManage(parentEvent, actor);

    const start = new Date(dto.startsAt);
    const end = new Date(dto.endsAt);

    if (end.getTime() <= start.getTime()) {
      throw new BadRequestException(
        'Session end time must be after start time',
      );
    }

    const session: EventSession = {
      id: `ses-${Date.now()}`,
      eventId,
      title: dto.title,
      startsAt: start.toISOString(),
      endsAt: end.toISOString(),
      room: dto.room,
    };

    data.sessions.push(session);
    await this.writeData(data);

    return session;
  }

  async updateSession(
    eventId: string,
    sessionId: string,
    dto: UpdateSessionDto,
    actor: EventActor,
  ): Promise<EventSession> {
    const data = await this.readData();

    const parentEvent = data.events.find((event) => event.id === eventId);

    if (!parentEvent) {
      throw new NotFoundException('Event not found');
    }

    const index = data.sessions.findIndex(
      (session) => session.id === sessionId && session.eventId === eventId,
    );

    if (index === -1) {
      throw new NotFoundException('Session not found');
    }

    this.assertCanManage(parentEvent, actor);
    const existing = data.sessions[index];

    const startsAt = dto.startsAt ?? existing.startsAt;
    const endsAt = dto.endsAt ?? existing.endsAt;

    const start = new Date(startsAt);
    const end = new Date(endsAt);

    if (end.getTime() <= start.getTime()) {
      throw new BadRequestException(
        'Session end time must be after start time',
      );
    }

    const updatedSession: EventSession = {
      ...existing,
      ...dto,
      id: existing.id,
      eventId: existing.eventId,
      startsAt: start.toISOString(),
      endsAt: end.toISOString(),
    };

    data.sessions[index] = updatedSession;
    await this.writeData(data);

    return updatedSession;
  }

  async removeSession(
    eventId: string,
    sessionId: string,
    actor: EventActor,
  ): Promise<EventSession> {
    const data = await this.readData();

    const parentEvent = data.events.find((event) => event.id === eventId);

    if (!parentEvent) {
      throw new NotFoundException('Event not found');
    }
    this.assertCanManage(parentEvent, actor);

    const index = data.sessions.findIndex(
      (session) => session.id === sessionId && session.eventId === eventId,
    );

    if (index === -1) {
      throw new NotFoundException('Session not found');
    }

    const [deletedSession] = data.sessions.splice(index, 1);

    await this.writeData(data);

    return deletedSession;
  }
  async findSession(
    eventId: string,
    sessionId: string,
    actor?: EventActor,
  ): Promise<EventSession> {
    const event = await this.findOne(eventId);
    if (actor) this.assertCanManage(event, actor);
    const data = await this.readData();

    const session = data.sessions.find(
      (item) => item.id === sessionId && item.eventId === eventId,
    );

    if (!session) {
      throw new NotFoundException('Session not found');
    }

    return session;
  }
}
