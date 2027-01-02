interface About {
  centerId: string;
  foodDriveId: string;
  /** ISO 8601 instant, in UTC. */
  at: string;
}

/** A notification that a center may receive several times for one food drive. */
export type Repeatable = About &
  (
    | { type: 'store-list-awaited' }
    /** The store now has this center, or no longer has it, for this food drive. */
    | { type: 'store-received' | 'store-handed-over'; storeId: string }
  );

/** A message shown inside the application to the managers of a center. */
export type Notification = Repeatable | (About & { type: 'food-drive-started' });

/** Port: where notifications are kept. */
export interface NotificationRepository {
  /** A center is told once for each food drive and type: the first notification stays. */
  add(notification: Notification): Promise<void>;
  /** The earlier ones stay. */
  addAgain(notification: Repeatable): Promise<void>;
  /** Whether the center still has one to read, for this food drive and type. */
  hasUnread(about: Pick<Notification, 'centerId' | 'foodDriveId' | 'type'>): Promise<boolean>;
  /**
   * Keeps the first date: marking twice changes nothing.
   * @returns false when this center has no such notification, even if another one has it
   */
  markRead(params: { id: string; centerId: string; at: Date }): Promise<boolean>;
}
