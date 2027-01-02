/** A message shown inside the application to the managers of a center. */
export interface Notification {
  centerId: string;
  type: 'food-drive-started' | 'store-list-awaited';
  foodDriveId: string;
  /** ISO 8601 instant, in UTC. */
  at: string;
}

/** The only notification that a center may receive several times for one food drive. */
export type Reminder = Notification & { type: 'store-list-awaited' };

/** Port: where notifications are kept. */
export interface NotificationRepository {
  /** A center is told once for each food drive and type: the first notification stays. */
  add(notification: Notification): Promise<void>;
  /** The earlier reminders stay. */
  addReminder(reminder: Reminder): Promise<void>;
  /** Whether the center still has one to read, for this food drive and type. */
  hasUnread(about: Omit<Notification, 'at'>): Promise<boolean>;
  /**
   * Keeps the first date: marking twice changes nothing.
   * @returns false when this center has no such notification, even if another one has it
   */
  markRead(params: { id: string; centerId: string; at: Date }): Promise<boolean>;
}
