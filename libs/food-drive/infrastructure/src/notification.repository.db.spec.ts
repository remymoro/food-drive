import type { Notification, NotificationRepository } from '@food-drive/food-drive-application';
import { InMemoryNotificationRepository } from '@food-drive/food-drive-application/testing';
import { describe, expect, it } from 'vitest';
import { PrismaNotificationRepository } from './index.js';
import { useFoodDriveDatabase } from './testing/food-drive-database.js';

const test = useFoodDriveDatabase();

const started: Notification = {
  centerId: 'center-1',
  type: 'food-drive-started',
  foodDriveId: 'drive-2027',
  at: '2027-02-05T08:00:00.123Z',
};

interface Kept {
  notifications: NotificationRepository;
  all: () => Promise<Notification[]>;
}

const inMemory = (): Kept => {
  const notifications = new InMemoryNotificationRepository();
  return { notifications, all: async () => notifications.all() };
};
const inPostgreSql = (): Kept => ({
  notifications: new PrismaNotificationRepository(test.current.database),
  all: async () => {
    const rows = await test.current.query<Notification & { at: Date }>(`
      SELECT center_id AS "centerId", food_drive_id AS "foodDriveId", at,
        replace(type::text, '_', '-') AS type
      FROM food_drive.notification ORDER BY id`);
    return rows.map((row) => ({ ...row, at: row.at.toISOString() }));
  },
});

describe.each([
  ['in memory', inMemory],
  ['in PostgreSQL', inPostgreSql],
])('the notifications %s', (_, open) => {
  it('are kept for each center and each food drive', async () => {
    const { notifications, all } = open();
    const others = [
      { ...started, centerId: 'center-2' },
      { ...started, foodDriveId: 'drive-2028' },
    ];

    for (const notification of [started, ...others]) {
      await notifications.add(notification);
    }

    expect(await all()).toEqual([started, ...others]);
  });

  it('are not repeated: the first one stays', async () => {
    const { notifications, all } = open();
    await notifications.add(started);

    await notifications.add({ ...started, at: '2027-02-05T09:00:00.000Z' });

    expect(await all()).toEqual([started]);
  });
});
