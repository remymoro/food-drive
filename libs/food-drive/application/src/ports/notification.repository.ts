/** A message shown inside the application to the managers of a center. */
export interface Notification {
  centerId: string;
  type: 'food-drive-started';
  foodDriveId: string;
  /** ISO 8601 instant, in UTC. */
  at: string;
}

/** Port: where notifications are kept. */
export interface NotificationRepository {
  /** A center is told once for each food drive and type: the first notification stays. */
  add(notification: Notification): Promise<void>;
  /**
   * Keeps the first date: marking twice changes nothing.
   * @returns false when this center has no such notification, even if another one has it
   */
  markRead(params: { id: string; centerId: string; at: Date }): Promise<boolean>;
}
