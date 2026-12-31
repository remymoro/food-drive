import { describe, expect, it } from 'vitest';
import { CreateFoodDrive } from './index.js';
import { InMemoryFoodDriveRepository, SequentialIds } from './testing/index.js';

function setup() {
  const foodDrives = new InMemoryFoodDriveRepository();
  return { foodDrives, createFoodDrive: new CreateFoodDrive(foodDrives, new SequentialIds('drive')) };
}

describe('CreateFoodDrive', () => {
  it('keeps the new food drive, in preparation, and gives its id', async () => {
    const { foodDrives, createFoodDrive } = setup();

    const id = await createFoodDrive.execute();

    expect(id).toBe('drive-1');
    expect(foodDrives.all()).toMatchObject([{ id: 'drive-1', status: 'preparation' }]);
  });
});
