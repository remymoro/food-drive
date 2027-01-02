import { createTestDatabase, type TestDatabase } from '@food-drive/shared-infrastructure/testing';
import { afterEach, beforeEach, expect, it } from 'vitest';

let test: TestDatabase;
beforeEach(async () => {
  test = await createTestDatabase(undefined, '20270102160000_remind_a_center');
  await test.query(`
    INSERT INTO food_drive.food_drive
      (id, name, year, start_day, end_day, status, closure_requested)
      VALUES ('drive', 'D', 2027, '2027-02-05', '2027-03-15', 'running', false);
    INSERT INTO food_drive.notification (center_id, food_drive_id, type, at, read_at) VALUES
      ('north', 'drive', 'food_drive_started', '2027-02-05T08:00:00Z', '2027-02-05T09:00:00Z'),
      ('south', 'drive', 'food_drive_started', '2027-02-05T08:00:00Z', NULL)`);
});
afterEach(() => test.drop());

it('keeps the notifications from before the reminders, read or not', async () => {
  const all = () => test.query<object>('SELECT * FROM food_drive.notification ORDER BY id');
  const before = await all();
  expect(before).toHaveLength(2);

  await test.update();

  expect(await all()).toEqual(before.map((row) => ({ ...row, occurrence: 1, store_id: null })));
});
