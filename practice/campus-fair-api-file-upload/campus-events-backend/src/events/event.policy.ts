import { Event } from './event.interface';
import { UserRole } from '../users/user-role.enum';

export interface EventActor {
  id: string;
  role: UserRole;
}

/** Pure resource-level authorization rules shared by event and session actions. */
export class EventPolicy {
  static canManage(actor: EventActor, event: Event): boolean {
    if (actor.role === UserRole.ADMIN) return true;
    const organizer =
      actor.role === UserRole.ORGANIZER || actor.role === UserRole.STAFF;
    const ownerId = event.organizerId ?? event.ownerId;
    return organizer && Boolean(ownerId) && ownerId === actor.id;
  }

  static canView(actor: EventActor | undefined, event: Event): boolean {
    return event.isPublished || Boolean(actor && EventPolicy.canManage(actor, event));
  }
}
