import { Test, TestingModule } from '@nestjs/testing';
import { describe, it, expect, beforeEach, jest } from '@jest/globals';
import { readFile, writeFile } from 'node:fs/promises';
import { EventsService, EventActor } from './events.service';
import { UserRole } from '../users/user-role.enum';

jest.mock('node:fs/promises', () => ({
  readFile: jest.fn(),
  writeFile: jest.fn(),
}));

const mockEvents = [
  {
    id: 'evt-101',
    title: 'Technology Conference',
    description: 'Campus technology conference.',
    location: 'Main Hall',
    eventDate: '2026-12-04T09:00:00.000Z',
    category: 'technology',
    isPublished: true,
    ownerId: 'organizer-a',
  },
  {
    id: 'evt-104',
    title: 'Science Exhibition',
    description: 'Student science projects.',
    location: 'Science Block',
    eventDate: '2026-12-20T09:00:00.000Z',
    category: 'science',
    isPublished: false,
    ownerId: 'organizer-b',
  },
];

const mockSessions = [
  {
    id: 'ses-201',
    eventId: 'evt-101',
    title: 'Opening Keynote',
    startsAt: '2026-12-04T09:00:00.000Z',
    endsAt: '2026-12-04T10:00:00.000Z',
    room: 'Hall A',
  },
];

describe('EventsService', () => {
  let service: EventsService;
  const admin: EventActor = { id: 'admin-1', role: UserRole.ADMIN };
  const organizerA: EventActor = { id: 'organizer-a', role: UserRole.STAFF };

  beforeEach(async () => {
    jest.clearAllMocks();

    const mockedReadFile = readFile as unknown as {
      mockResolvedValue: (value: string) => void;
    };

    mockedReadFile.mockResolvedValue(
      JSON.stringify({
        events: mockEvents,
        sessions: mockSessions,
      }),
    );

    const module: TestingModule = await Test.createTestingModule({
      providers: [EventsService],
    }).compile();

    service = module.get<EventsService>(EventsService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('should return all events for staff when no publication filter is provided', async () => {
    const result = await service.findAllForStaff({}, admin);

    expect(result.total).toBe(2);
    expect(result.items).toHaveLength(2);
  });

  it('should return only published events in the public event list', async () => {
    const result = await service.findAll({});

    expect(result.total).toBe(1);
    expect(result.items).toHaveLength(1);
    expect(result.items[0].isPublished).toBe(true);
  });

  it('should filter staff events by category', async () => {
    const result = await service.findAllForStaff(
      {
        category: 'science',
      },
      admin,
    );

    expect(result.total).toBe(1);
    expect(result.items[0].title).toBe('Science Exhibition');
  });

  it('should return only unpublished events when requested by staff', async () => {
    const result = await service.findAllForStaff(
      {
        isPublished: 'false',
      },
      admin,
    );

    expect(result.total).toBe(1);
    expect(result.items[0].isPublished).toBe(false);
  });

  it('should return sessions belonging to an event', async () => {
    const result = await service.findSessions('evt-101');

    expect(result).toHaveLength(1);
    expect(result[0].title).toBe('Opening Keynote');
  });

  it('should save a newly created event to the JSON file', async () => {
    const mockedWriteFile = writeFile as unknown as {
      mockResolvedValue: (value: undefined) => void;
      mock: { calls: unknown[][] };
    };

    mockedWriteFile.mockResolvedValue(undefined);

    const result = await service.create(
      {
        title: 'Test Event',
        description: 'Testing JSON storage',
        location: 'Main Hall',
        eventDate: '2026-12-30T09:00:00.000Z',
        category: 'technology',
      },
      organizerA,
    );

    expect(result.title).toBe('Test Event');
    expect(result.isPublished).toBe(false);
    expect(writeFile).toHaveBeenCalledTimes(1);

    const savedContent = mockedWriteFile.mock.calls[0][1] as string;
    const savedData = JSON.parse(savedContent);

    expect(savedData.events).toHaveLength(3);
    expect(savedData.events[2].title).toBe('Test Event');
  });

  it('should return only the authenticated organizer events in the management list', async () => {
    const result = await service.findAllForStaff({}, organizerA);

    expect(result.total).toBe(1);
    expect(result.items).toHaveLength(1);
    expect(result.items[0].id).toBe('evt-101');
  });

  it('should allow an organizer to read their own event for management', async () => {
    const result = await service.findOneForManagement('evt-101', organizerA);
    expect(result.ownerId).toBe(organizerA.id);
  });

  it('should reject an organizer trying to manage another organizer event', async () => {
    await expect(
      service.findOneForManagement('evt-104', organizerA),
    ).rejects.toMatchObject({ status: 404 });
  });

  it('should allow an administrator to manage another organizer event', async () => {
    const result = await service.findOneForManagement('evt-104', admin);
    expect(result.id).toBe('evt-104');
  });

  it('should store the authenticated organizer as event owner', async () => {
    const mockedWriteFile = writeFile as unknown as {
      mockResolvedValue: (value: undefined) => void;
      mock: { calls: unknown[][] };
    };
    mockedWriteFile.mockResolvedValue(undefined);

    const result = await service.create(
      {
        title: 'Owned Event',
        description: 'Organizer-owned event',
        location: 'Room A',
        eventDate: '2026-12-30T09:00:00.000Z',
        category: 'technology',
      },
      organizerA,
    );

    expect(result.ownerId).toBe(organizerA.id);
  });

    it('should reject an organizer updating a session under another organizer event', async () => {
      await expect(
        service.updateSession(
          'evt-104',
          'ses-201',
          { title: 'Unauthorized update' },
          organizerA,
        ),
      ).rejects.toMatchObject({ status: 404 });
    });

    it('should reject an organizer deleting a session under another organizer event', async () => {
      await expect(
        service.removeSession('evt-104', 'ses-201', organizerA),
      ).rejects.toMatchObject({ status: 404 });
    });

    it('should reject an organizer viewing another organizer event sessions', async () => {
      await expect(
        service.findSessions('evt-104', organizerA),
      ).rejects.toMatchObject({ status: 404 });
    });

    it('should reject an organizer viewing another organizer event session details', async () => {
      await expect(
        service.findSession('evt-104', 'ses-201', organizerA),
      ).rejects.toMatchObject({ status: 404 });
    });
  it('should reject an organizer creating a session under another organizer event', async () => {
    await expect(
      service.createSession(
        'evt-104',
        {
          title: 'Unauthorized session',
          startsAt: '2026-12-20T10:00:00.000Z',
          endsAt: '2026-12-20T11:00:00.000Z',
          room: 'Room B',
        },
        organizerA,
      ),
    ).rejects.toMatchObject({ status: 404 });
  });

  it('should reject an organizer updating another organizer event', async () => {
    await expect(
      service.update('evt-104', { title: 'Tampered title' }, organizerA),
    ).rejects.toMatchObject({ status: 404 });
  });

  it('should reject an organizer deleting another organizer event', async () => {
    await expect(service.remove('evt-104', organizerA)).rejects.toMatchObject({
      status: 404,
    });
  });
});
