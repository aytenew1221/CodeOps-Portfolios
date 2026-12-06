import { describe, it, expect } from '@jest/globals';
import { EventPolicy } from './event.policy';
import { Event } from './event.interface';
import { UserRole } from '../users/user-role.enum';

const event: Event = {
  id: 'evt-1',
  title: 'Campus Fair',
  description: 'Annual fair',
  location: 'Main Hall',
  eventDate: '2026-12-20T09:00:00.000Z',
  category: 'campus',
  isPublished: false,
  organizerId: 'organizer-1',
};

describe('EventPolicy', () => {
  it('allows ADMIN to manage any event', () => {
    expect(EventPolicy.canManage({ id: 'admin-1', role: UserRole.ADMIN }, event)).toBe(true);
  });

  it('allows an ORGANIZER to manage their own event', () => {
    expect(EventPolicy.canManage({ id: 'organizer-1', role: UserRole.ORGANIZER }, event)).toBe(true);
  });

  it('denies an ORGANIZER from managing another organizer event', () => {
    expect(EventPolicy.canManage({ id: 'organizer-2', role: UserRole.ORGANIZER }, event)).toBe(false);
  });

  it('denies STUDENT from managing an event', () => {
    expect(EventPolicy.canManage({ id: 'student-1', role: UserRole.STUDENT }, event)).toBe(false);
  });

  it('allows everyone to view published events', () => {
    expect(EventPolicy.canView(undefined, { ...event, isPublished: true })).toBe(true);
  });

  it('keeps unpublished events private to the owner and ADMIN', () => {
    expect(EventPolicy.canView(undefined, event)).toBe(false);
    expect(EventPolicy.canView({ id: 'organizer-1', role: UserRole.ORGANIZER }, event)).toBe(true);
    expect(EventPolicy.canView({ id: 'organizer-2', role: UserRole.ORGANIZER }, event)).toBe(false);
  });

  it('supports legacy STAFF accounts and ownerId records', () => {
    expect(EventPolicy.canManage(
      { id: 'staff-1', role: UserRole.STAFF },
      { ...event, organizerId: undefined, ownerId: 'staff-1' },
    )).toBe(true);
  });
});
