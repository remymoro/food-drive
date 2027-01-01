import type { Notification, NotificationRepository } from '../ports/notification.repository.js';

export class InMemoryNotificationRepository implements NotificationRepository {
  readonly #rows: Notification[] = [];

  async add(notification: Notification): Promise<void> {
    const known = this.#rows.some(
      ({ centerId, foodDriveId, type }) =>
        centerId === notification.centerId &&
        foodDriveId === notification.foodDriveId &&
        type === notification.type,
    );
    if (!known) {
      this.#rows.push(notification);
    }
  }

  /** For assertions only: what was saved. */
  all(): Notification[] {
    return this.#rows;
  }
}
