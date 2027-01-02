import type { Notification, NotificationRepository, Repeatable } from '../ports/notification.repository.js';

export class InMemoryNotificationRepository implements NotificationRepository {
  /** The id of a notification is its place, from 1. */
  readonly #rows: Notification[] = [];
  readonly #readAt = new Map<string, string>();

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

  async addAgain(notification: Repeatable): Promise<void> {
    this.#rows.push(notification);
  }

  async hasUnread({
    centerId,
    foodDriveId,
    type,
  }: Pick<Notification, 'centerId' | 'foodDriveId' | 'type'>): Promise<boolean> {
    return this.#rows.some(
      (row, place) =>
        row.centerId === centerId &&
        row.foodDriveId === foodDriveId &&
        row.type === type &&
        !this.#readAt.has(String(place + 1)),
    );
  }

  async markRead({ id, centerId, at }: { id: string; centerId: string; at: Date }) {
    const index = this.#rows.findIndex((_, place) => String(place + 1) === id);
    if (this.#rows[index]?.centerId !== centerId) {
      return false;
    }
    this.#readAt.set(id, this.#readAt.get(id) ?? at.toISOString());
    return true;
  }

  /** For assertions only: what was saved. */
  all(): Notification[] {
    return this.#rows;
  }

  /** For assertions only. */
  readAt(id: string): string | undefined {
    return this.#readAt.get(id);
  }
}
