import type { Notification, NotificationRepository } from '@food-drive/food-drive-application';
import { connectionOf, type Database } from '@food-drive/shared-infrastructure';

/** An enum of the database has no hyphen. */
const COLUMN_TYPE = { 'food-drive-started': 'food_drive_started' } as const;

export class PrismaNotificationRepository implements NotificationRepository {
  constructor(private readonly database: Database) {}

  async add({ centerId, foodDriveId, type, at }: Notification): Promise<void> {
    await connectionOf(this.database).notification.createMany({
      data: { centerId, foodDriveId, type: COLUMN_TYPE[type], at },
      skipDuplicates: true,
    });
  }
}
