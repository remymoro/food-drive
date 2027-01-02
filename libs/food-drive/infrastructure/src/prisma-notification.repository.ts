import type { Notification, NotificationRepository, Reminder } from '@food-drive/food-drive-application';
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

  /** The food drive is locked meanwhile: two reminders never take the same number. */
  async addReminder({ centerId, foodDriveId, type, at }: Reminder): Promise<void> {
    const { notification } = connectionOf(this.database);
    const about = { centerId, foodDriveId, type: COLUMN_TYPE[type] };
    const earlier = await notification.count({ where: about });
    await notification.create({ data: { ...about, at, occurrence: earlier + 1 } });
  }

  async hasUnread({ centerId, foodDriveId, type }: Omit<Notification, 'at'>): Promise<boolean> {
    const unread = await connectionOf(this.database).notification.count({
      where: { centerId, foodDriveId, type: COLUMN_TYPE[type], readAt: null },
    });
    return unread > 0;
  }

  async markRead({ id, centerId, at }: { id: string; centerId: string; at: Date }) {
    const number = toNumber(id);
    if (number === undefined) {
      return false;
    }
    const { notification } = connectionOf(this.database);
    // In one statement: of two readers at the same time, the first one leaves its date.
    await notification.updateMany({
      where: { id: number, centerId, readAt: null },
      data: { readAt: at },
    });
    return (await notification.count({ where: { id: number, centerId } })) > 0;
  }
}

/** What is not one of our numbers names no notification. */
function toNumber(id: string): number | undefined {
  return /^[1-9]\d{0,8}$/.test(id) ? Number(id) : undefined;
}
