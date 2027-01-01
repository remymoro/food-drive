import type { Notification, NotificationRepository } from '@food-drive/food-drive-application';
import { connectionOf, type Database } from '@food-drive/shared-infrastructure';
import { COLUMN_TYPE } from './notification-type.js';

export class PrismaNotificationRepository implements NotificationRepository {
  constructor(private readonly database: Database) {}

  async add({ centerId, foodDriveId, type, at }: Notification): Promise<void> {
    await connectionOf(this.database).notification.createMany({
      data: { centerId, foodDriveId, type: COLUMN_TYPE[type], at },
      skipDuplicates: true,
    });
  }
}
