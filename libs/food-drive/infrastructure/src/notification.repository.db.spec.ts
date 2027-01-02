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
  firstId: () => Promise<string>;
}

const inMemory = (): Kept => {
  const notifications = new InMemoryNotificationRepository();
  return { notifications, all: async () => notifications.all(), firstId: async () => '1' };
};
const inPostgreSql = (): Kept => ({
  notifications: new PrismaNotificationRepository(test.current.database),
  firstId: async () => {
    const [row] = await test.current.query<{ id: number }>(
      'SELECT min(id) AS id FROM food_drive.notification',
    );
    return String(row?.id);
  },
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

  it('can be told again on purpose, and are unread until the last one is read', async () => {
    const { notifications, all, firstId } = open();
    const awaited = { ...started, type: 'store-list-awaited' } as const;
    expect(await notifications.hasUnread(awaited)).toBe(false);

    await notifications.addAgain(awaited);
    expect(await notifications.hasUnread(awaited)).toBe(true);
    expect(await notifications.hasUnread(started)).toBe(false);
    expect(await notifications.hasUnread({ ...awaited, centerId: 'center-2' })).toBe(false);

    const at = new Date('2027-02-06T08:00:00Z');
    await notifications.markRead({ id: await firstId(), centerId: 'center-1', at });
    expect(await notifications.hasUnread(awaited)).toBe(false);

    await notifications.addAgain({ ...awaited, at: '2027-02-07T08:00:00.000Z' });
    expect(await notifications.hasUnread(awaited)).toBe(true);
    expect(await all()).toHaveLength(2);
  });
});

it('tells the start only once, even to whoever writes in the database with another number', async () => {
  await new PrismaNotificationRepository(test.current.database).add(started);

  await expect(
    test.current.query(`
      INSERT INTO food_drive.notification (center_id, food_drive_id, type, at, occurrence)
      SELECT center_id, food_drive_id, type, at, 2 FROM food_drive.notification`),
  ).rejects.toMatchObject({ constraint: 'notification_start_once_check' });
});

it('names a store only when it is about one', async () => {
  const notifications = new PrismaNotificationRepository(test.current.database);
  const about = { centerId: 'center-1', foodDriveId: 'drive-2027', at: started.at };
  await notifications.addAgain({ ...about, type: 'store-received', storeId: 'market' });
  await notifications.addAgain({ ...about, type: 'store-list-awaited' });

  expect(
    await test.current.query('SELECT type, store_id FROM food_drive.notification ORDER BY id'),
  ).toEqual([
    { type: 'store_received', store_id: 'market' },
    { type: 'store_list_awaited', store_id: null },
  ]);
  await expect(
    test.current.query(
      "UPDATE food_drive.notification SET store_id = NULL WHERE type = 'store_received'",
    ),
  ).rejects.toMatchObject({ constraint: 'notification_store_check' });
});

describe('a notification that is read, in PostgreSQL', () => {
  const first = new Date('2027-02-05T09:00:00.123Z');
  const later = new Date('2027-02-06T09:00:00.000Z');
  const open = async () => {
    const notifications = new PrismaNotificationRepository(test.current.database);
    await notifications.add(started);
    const [row] = await test.current.query<{ id: number }>('SELECT id FROM food_drive.notification');
    const readAt = async () => {
      const [{ read_at } = { read_at: null }] = await test.current.query<{ read_at: Date | null }>(
        'SELECT read_at FROM food_drive.notification',
      );
      return read_at?.toISOString();
    };
    return { notifications, id: String(row?.id), readAt };
  };

  it('keeps its first date', async () => {
    const { notifications, id, readAt } = await open();

    expect(await notifications.markRead({ id, centerId: 'center-1', at: first })).toBe(true);
    expect(await notifications.markRead({ id, centerId: 'center-1', at: later })).toBe(true);

    expect(await readAt()).toBe(first.toISOString());
  });

  it('does not exist for another center', async () => {
    const { notifications, id, readAt } = await open();

    expect(await notifications.markRead({ id, centerId: 'center-2', at: first })).toBe(false);
    expect(await readAt()).toBeUndefined();
  });

  it.each(['', '0', '-1', '1.5', '1e3', 'abc', '99999999999999'])(
    'is not named by %j',
    async (id) => {
      const { notifications } = await open();

      expect(await notifications.markRead({ id, centerId: 'center-1', at: first })).toBe(false);
    },
  );
});
