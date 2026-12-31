import type { FoodDriveStarted } from '@food-drive/food-drive-domain';
import type { Directory } from './directory.js';
import type { NotificationRepository } from './notification.repository.js';

/**
 * Listens to the start of a food drive. Every active center is told, so that a
 * forgotten store can be reported.
 */
export class NotifyCentersOfStart {
  constructor(
    private readonly directory: Directory,
    private readonly notifications: NotificationRepository,
  ) {}

  async handle({ type, foodDriveId, at }: FoodDriveStarted): Promise<void> {
    for (const centerId of await this.directory.centerIds()) {
      await this.notifications.add({ centerId, type, foodDriveId, at });
    }
  }
}
