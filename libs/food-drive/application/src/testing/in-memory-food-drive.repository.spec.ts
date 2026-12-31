import { FoodDrive } from '@food-drive/food-drive-domain';
import { describe, expect, it } from 'vitest';
import { InMemoryFoodDriveRepository } from './index.js';

const foodDrive = FoodDrive.create(
  { id: 'drive-1', name: 'Collecte 2027', startDay: '2027-02-05', endDay: '2027-03-15' },
  new Date('2027-01-10T09:00:00Z'),
);

describe('the food drive repository', () => {
  it('gives back an equal food drive, not the same object', async () => {
    const foodDrives = new InMemoryFoodDriveRepository();
    await foodDrives.save(foodDrive);

    const reloaded = await foodDrives.findById('drive-1');

    expect(reloaded).not.toBe(foodDrive);
    expect(reloaded?.toSnapshot()).toEqual(foodDrive.toSnapshot());
  });

  it('finds nothing for an unknown id or year', async () => {
    const foodDrives = new InMemoryFoodDriveRepository();
    await foodDrives.save(foodDrive);

    expect(await foodDrives.findById('unknown')).toBeUndefined();
    expect(await foodDrives.findByYear(2026)).toBeUndefined();
  });
});
