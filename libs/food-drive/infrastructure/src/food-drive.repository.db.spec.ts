import type { FoodDriveRepository } from '@food-drive/food-drive-application';
import { InMemoryFoodDriveRepository } from '@food-drive/food-drive-application/testing';
import { FoodDrive, type FoodDriveSnapshot } from '@food-drive/food-drive-domain';
import { createTestDatabase, type TestDatabase } from '@food-drive/shared-infrastructure/testing';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { PrismaFoodDriveRepository } from './index.js';

let test: TestDatabase;
beforeAll(async () => {
  test = await createTestDatabase();
});
afterAll(() => test.drop());

const drive2027: FoodDriveSnapshot = {
  id: 'drive-2027',
  name: 'Collecte 2027',
  startDay: '2027-02-05',
  endDay: '2027-03-15',
  status: 'preparation',
};
const closed = { type: 'closed', by: 'admin-1', at: '2027-03-16T10:00:00.000Z' } as const;
const reopened = {
  type: 'reopened',
  reason: 'Forgotten parcels',
  by: 'admin-1',
  at: '2027-03-20T10:00:00.123Z',
} as const;

/** The memory and PostgreSQL behave the same: one list of tests for both. */
describe.each([
  ['in memory', () => new InMemoryFoodDriveRepository()],
  ['in PostgreSQL', () => new PrismaFoodDriveRepository(test.database)],
])('the food drive repository %s', (_, open) => {
  let foodDrives: FoodDriveRepository;
  const save = (snapshot: FoodDriveSnapshot) => foodDrives.save(FoodDrive.restore(snapshot));
  const reload = async (id: string) => (await foodDrives.findById(id))?.toSnapshot();

  beforeEach(async () => {
    await test.query('TRUNCATE food_drive.food_drive CASCADE');
    foodDrives = open();
  });

  it.each<[string, FoodDriveSnapshot]>([
    ['in preparation', drive2027],
    ['running, with its closure requested', { ...drive2027, status: 'running', closureRequested: true }],
    ['finished', { ...drive2027, status: 'finished', closureHistory: [closed] }],
    [
      'in correction',
      {
        ...drive2027,
        status: 'correcting',
        closureRequested: true,
        closureHistory: [closed, reopened],
      },
    ],
  ])('gives back the same food drive: %s', async (_, snapshot) => {
    await save(snapshot);

    expect(await reload('drive-2027')).toEqual(snapshot);
  });

  it('gives back another object, so that a change must be saved', async () => {
    const foodDrive = FoodDrive.restore(drive2027);
    await foodDrives.save(foodDrive);

    expect(await foodDrives.findById('drive-2027')).not.toBe(foodDrive);
  });

  it('replaces a food drive saved again, and adds to its history in order', async () => {
    await save({ ...drive2027, status: 'finished', closureHistory: [closed] });
    const again: FoodDriveSnapshot = {
      ...drive2027,
      name: 'Collecte de printemps',
      endDay: '2027-03-20',
      status: 'finished',
      closureHistory: [closed, reopened, { ...closed, at: '2027-03-21T10:00:00.000Z' }],
    };

    await save(again);

    expect(await reload('drive-2027')).toEqual(again);
  });

  it('finds the food drive of a year', async () => {
    await save(drive2027);

    expect((await foodDrives.findByYear(2027))?.id).toBe('drive-2027');
    expect(await foodDrives.findByYear(2026)).toBeUndefined();
    expect(await foodDrives.findById('unknown')).toBeUndefined();
  });

  it('refuses a second food drive in the same year, and keeps the first', async () => {
    await save(drive2027);

    await expect(save({ ...drive2027, id: 'other', name: 'Autre' })).rejects.toMatchObject({
      code: 'food-drive-year-taken',
    });
    expect(await reload('other')).toBeUndefined();
    expect(await reload('drive-2027')).toEqual(drive2027);
  });

  it('refuses to move a food drive to a year that is taken', async () => {
    await save(drive2027);
    const drive2028 = {
      ...drive2027,
      id: 'drive-2028',
      startDay: '2028-02-04',
      endDay: '2028-03-13',
    };
    await save(drive2028);

    await expect(save({ ...drive2027, id: 'drive-2028' })).rejects.toMatchObject({
      code: 'food-drive-year-taken',
    });
    expect(await reload('drive-2028')).toEqual(drive2028);
  });
});

it('keeps only one of two food drives of the same year created together', async () => {
  await test.query('TRUNCATE food_drive.food_drive CASCADE');
  const foodDrives = new PrismaFoodDriveRepository(test.database);
  const results = await Promise.allSettled(
    ['drive-a', 'drive-b'].map((id) => foodDrives.save(FoodDrive.restore({ ...drive2027, id }))),
  );

  expect(results.map(({ status }) => status).sort()).toEqual(['fulfilled', 'rejected']);
  expect(await test.query('SELECT id FROM food_drive.food_drive')).toHaveLength(1);
});
