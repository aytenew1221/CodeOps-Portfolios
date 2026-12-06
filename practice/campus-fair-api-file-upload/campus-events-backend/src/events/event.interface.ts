export interface Event {
  id: string;
  title: string;
  description: string;
  location: string;
  eventDate: string;
  category: string;
  isPublished: boolean;
  /** Canonical owner ID for resource-level authorization. */
  organizerId?: string;
  /** Backward compatibility with records created by earlier versions. */
  ownerId?: string;
  /** Server-generated poster filename stored under ./uploads. */
  posterFile?: string;
}

export interface EventSession {
  id: string;
  eventId: string;
  title: string;
  startsAt: string;
  endsAt: string;
  room: string;
}
