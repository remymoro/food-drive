import { expect, it } from 'vitest';
import { PrismaNotificationRepository } from './index.js';
import { useFoodDriveDatabase } from './testing/food-drive-database.js';

const test = useFoodDriveDatabase();

it('keeps the notification of each center', async () => {
  const notifications = new PrismaNotificationRepository(test.current.database);
  const started = {
    type: 'food-drive-started',
    foodDriveId: 'drive-2027',
    at: '2027-02-05T08:00:00.123Z',
  } as const;

  await notifications.add({ ...started, centerId: 'center-1' });
  await notifications.add({ ...started, centerId: 'center-2' });

  expect(
    await test.current.query(
      'SELECT center_id, food_drive_id, type, at FROM food_drive.notification ORDER BY center_id',
    ),
  ).toEqual(
    ['center-1', 'center-2'].map((center_id) => ({
      center_id,
      food_drive_id: 'drive-2027',
      type: 'food_drive_started',
      at: new Date('2027-02-05T08:00:00.123Z'),
    })),
  );
});
