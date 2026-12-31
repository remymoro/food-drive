import { FoodDrive, type FoodDriveStatus } from '@food-drive/food-drive-domain';
import { FixedClock } from '@food-drive/shared-application/testing';
import { InMemoryCenterStoreListRepository } from './in-memory-center-store-list.repository.js';
import { InMemoryDirectory } from './in-memory-directory.js';
import { InMemoryFoodDriveRepository } from './in-memory-food-drive.repository.js';

/** One food drive, two centers: center-1 has store-1 and store-2, center-2 has store-3. */
export async function surveySetup({ status = 'preparation' as FoodDriveStatus } = {}) {
  const foodDrives = new InMemoryFoodDriveRepository();
  await foodDrives.save(
    FoodDrive.restore({
      id: 'drive-2027',
      name: 'Collecte 2027',
      startDay: '2027-02-05',
      endDay: '2027-03-15',
      status,
    }),
  );
  const directory = new InMemoryDirectory()
    .attach('store-1', 'center-1')
    .attach('store-2', 'center-1')
    .attach('store-3', 'center-2');
  return {
    foodDrives,
    directory,
    storeLists: new InMemoryCenterStoreListRepository(),
    clock: new FixedClock('2027-01-12T10:00:00Z'),
  };
}
