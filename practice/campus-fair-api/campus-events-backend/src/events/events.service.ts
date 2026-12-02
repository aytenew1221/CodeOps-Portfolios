import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
  InternalServerErrorException,
} from '@nestjs/common';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { Event, EventSession } from './event.interface';
import { UserRole } from '../users/user-role.enum';
import { CreateEventDto } from './dto/create-event.dto';
import { FindEventsQueryDto } from './dto/find-events-query.dto';
import { UpdateEventDto } from './dto/update-event.dto';
import { CreateSessionDto } from './dto/create-session.dto';
import { UpdateSessionDto } from './dto/update-session.dto';

export interface EventActor {
  id: string;
  role: UserRole;
}

interface EventsFile {
  events: Event[];
  sessions: EventSession[];
}

@Injectable()
export class EventsService {
  private readonly filePath = join(process.cwd(), 'data', 'events.json');

  /**
   * ADMIN can manage every event. STAFF can manage only events whose ownerId
   * matches their authenticated user ID. Legacy events without ownerId are
   * intentionally manageable by ADMIN only.
   */
  private assertCanManage(event: Event, actor: EventActor): void {
    if (actor.role === UserRole.ADMIN) return;

    if (actor.role !== UserRole.STAFF || event.ownerId !== actor.id) {
      throw new ForbiddenException(
        'You do not have permission to manage this event',
      );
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

      const ownerMatches = ownerId === undefined || event.ownerId === ownerId;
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
      ownerId: existingEvent.ownerId,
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
    this.assertCanManage(parentEvent, actor);

    const index = data.sessions.findIndex(
      (session) => session.id === sessionId && session.eventId === eventId,
    );

    if (index === -1) {
      throw new NotFoundException('Session not found');
    }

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
