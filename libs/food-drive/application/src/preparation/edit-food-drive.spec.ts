import { FoodDrive } from '@food-drive/food-drive-domain';
import { FixedClock } from '@food-drive/shared-application/testing';
import { describe, expect, it } from 'vitest';
import { EditFoodDrive } from '../index.js';
import { InMemoryFoodDriveRepository, InMemoryFoodDriveTransaction } from '../testing/index.js';

const drive2027 = {
  id: 'drive-2027',
  name: 'Collecte 2027',
  startDay: '2027-02-05',
  endDay: '2027-03-15',
  status: 'preparation',
} as const;
const drive2028 = {
  ...drive2027,
  id: 'drive-2028',
  startDay: '2028-02-04',
  endDay: '2028-03-15',
} as const;

async function setup() {
  const foodDrives = new InMemoryFoodDriveRepository();
  await foodDrives.save(FoodDrive.restore(drive2027));
  await foodDrives.save(FoodDrive.restore(drive2028));
  const clock = new FixedClock('2027-01-10T09:00:00Z');
  const transaction = new InMemoryFoodDriveTransaction();
  return { foodDrives, editFoodDrive: new EditFoodDrive(transaction, foodDrives, clock) };
}

const stored = async (foodDrives: InMemoryFoodDriveRepository, id: string) =>
  (await foodDrives.findById(id))?.toSnapshot();

describe('EditFoodDrive', () => {
  it('keeps the new name and days', async () => {
    const { foodDrives, editFoodDrive } = await setup();
    const changes = { name: 'Printemps', startDay: '2027-02-12', endDay: '2027-03-20' };

    await editFoodDrive.execute({ foodDriveId: 'drive-2027', ...changes });

    expect(await stored(foodDrives, 'drive-2027')).toEqual({ ...drive2027, ...changes });
  });

  it('refuses to move to a year that has another food drive', async () => {
    const { foodDrives, editFoodDrive } = await setup();

    await expect(
      editFoodDrive.execute({
        foodDriveId: 'drive-2027',
        name: 'Collecte 2027',
        startDay: '2028-05-01',
        endDay: '2028-05-15',
      }),
    ).rejects.toMatchObject({ code: 'food-drive-year-taken' });
    expect(await stored(foodDrives, 'drive-2027')).toEqual(drive2027);
  });

  it('refuses an unknown food drive', async () => {
    const { editFoodDrive } = await setup();

    await expect(
      editFoodDrive.execute({ ...drive2027, foodDriveId: 'unknown' }),
    ).rejects.toMatchObject({ code: 'food-drive-not-found' });
  });
});
