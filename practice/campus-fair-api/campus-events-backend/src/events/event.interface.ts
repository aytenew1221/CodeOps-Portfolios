export interface Event {
  id: string;
  title: string;
  description: string;
  location: string;
  eventDate: string;
  category: string;
  isPublished: boolean;
  /**
   * User ID of the organizer who created the event.
   * Optional only for backward compatibility with events created before
   * resource-level authorization was introduced.
   */
  ownerId?: string;
}

export interface EventSession {
  id: string;
  eventId: string;
  title: string;
  startsAt: string;
  endsAt: string;
  room: string;
}
