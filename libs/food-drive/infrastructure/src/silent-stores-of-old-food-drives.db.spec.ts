import { createTestDatabase, type TestDatabase } from '@food-drive/shared-infrastructure/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

const participations = () =>
  test.query<{ line: string }>(`
    SELECT concat_ws(' ', food_drive_id, store_id, managing_center_id) AS line
    FROM food_drive.store_participation ORDER BY 1`);

let test: TestDatabase;
beforeEach(async () => {
  test = await createTestDatabase(
    undefined,
    '20270102100000_keep_the_silent_stores_of_past_food_drives',
  );
  await test.query(`
    INSERT INTO directory.center (id, name) VALUES ('north', 'N'), ('south', 'S');
    INSERT INTO directory.store (id, name, center_id, street, postal_code, city) VALUES
      ('market', 'M', 'north', '1 Main Street', '00100', 'Lowtown'),
      ('plaza', 'P', 'south', '2 Main Street', '00100', 'Lowtown');
    INSERT INTO food_drive.food_drive
      (id, name, year, start_day, end_day, status, closure_requested) VALUES
      ('finished', 'F', 2025, '2025-02-05', '2025-03-15', 'finished', false),
      ('correcting', 'C', 2026, '2026-02-05', '2026-03-15', 'correcting', false),
      ('preparation', 'P', 2028, '2028-02-05', '2028-03-15', 'preparation', false);
    INSERT INTO food_drive.store_participation (food_drive_id, store_id, managing_center_id)
      VALUES ('finished', 'market', 'south')`);
});
afterEach(() => test.drop());

/** These food drives were closed when nobody wrote down their silent stores. */
describe('a food drive that was closed before', () => {
  it('receives the stores it did not know, and keeps the ones it knew', async () => {
    await test.update();

    expect((await participations()).map(({ line }) => line)).toEqual([
      'correcting market north',
      'correcting plaza south',
      'finished market south',
      'finished plaza south',
    ]);
  });
});
