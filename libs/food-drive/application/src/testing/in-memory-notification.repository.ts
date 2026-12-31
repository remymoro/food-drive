import type { Notification, NotificationRepository } from '../notification.repository.js';

export class InMemoryNotificationRepository implements NotificationRepository {
  readonly #rows: Notification[] = [];

  async add(notification: Notification): Promise<void> {
    this.#rows.push(notification);
  }

  /** For assertions only: what was saved. */
  all(): Notification[] {
    return this.#rows;
  }
}
