import { FixedClock } from '@food-drive/shared-application/testing';
import { describe, expect, it } from 'vitest';
import { CreateFoodDrive } from './index.js';
import { InMemoryFoodDriveRepository, SequentialIds } from './testing/index.js';

const command = { name: 'Collecte 2027', startDay: '2027-02-05', endDay: '2027-03-15' };

function setup({ now = '2027-01-10T09:00:00Z' } = {}) {
  const foodDrives = new InMemoryFoodDriveRepository();
  const createFoodDrive = new CreateFoodDrive(
    foodDrives,
    new SequentialIds('drive'),
    new FixedClock(now),
  );
  return { foodDrives, createFoodDrive };
}

describe('CreateFoodDrive', () => {
  it('keeps the new food drive, in preparation, and gives its id', async () => {
    const { foodDrives, createFoodDrive } = setup();

    const id = await createFoodDrive.execute(command);

    expect(id).toBe('drive-1');
    expect(foodDrives.all()).toMatchObject([{ id: 'drive-1', status: 'preparation' }]);
  });

  it('keeps nothing when the domain refuses', async () => {
    const { foodDrives, createFoodDrive } = setup();

    await expect(createFoodDrive.execute({ ...command, name: ' ' })).rejects.toMatchObject({
      code: 'food-drive-name-required',
    });
    expect(foodDrives.all()).toEqual([]);
  });

  it('compares the first day with the time of the clock', async () => {
    const { createFoodDrive } = setup({ now: '2027-02-06T09:00:00Z' });

    await expect(createFoodDrive.execute(command)).rejects.toMatchObject({
      code: 'food-drive-start-in-past',
    });
  });
});
