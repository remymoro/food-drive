import { FoodDrive, FoodDriveCatalog, type FoodDriveStatus } from '@food-drive/food-drive-domain';
import { FixedClock } from '@food-drive/shared-application/testing';
import { InMemoryCenterProgressRepository } from './in-memory-center-progress.repository.js';
import { InMemoryDirectory } from './in-memory-directory.js';
import { InMemoryFoodDriveCatalogRepository } from './in-memory-food-drive-catalog.repository.js';
import { InMemoryFoodDriveRepository } from './in-memory-food-drive.repository.js';
import { InMemoryFoodDriveTransaction } from './in-memory-food-drive-transaction.js';
import { InMemoryStoreListValidationRepository } from './in-memory-store-list-validation.repository.js';
import { InMemoryStoreParticipationRepository } from './in-memory-store-participation.repository.js';
import { InMemoryWeighingRepository } from './in-memory-weighing.repository.js';

/**
 * One food drive and three centers: center-1 has store-1 and store-2, center-2
 * has store-3, center-3 has no store. Once started, the food drive has its catalog.
 */
export async function surveySetup({
  status = 'preparation' as FoodDriveStatus,
  now = '2027-01-12T10:00:00Z',
} = {}) {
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
  const directory = new InMemoryDirectory(['center-1', 'center-2', 'center-3'])
    .attach('store-1', 'center-1')
    .attach('store-2', 'center-1')
    .attach('store-3', 'center-2');
  const catalogs = new InMemoryFoodDriveCatalogRepository();
  if (status !== 'preparation') {
    const products = await directory.products();
    await catalogs.add(FoodDriveCatalog.freeze({ foodDriveId: 'drive-2027', products }, new Date(now)));
  }
  return {
    transaction: new InMemoryFoodDriveTransaction(),
    foodDrives,
    directory,
    catalogs,
    participations: new InMemoryStoreParticipationRepository(),
    validations: new InMemoryStoreListValidationRepository(),
    weighings: new InMemoryWeighingRepository(),
    progresses: new InMemoryCenterProgressRepository(),
    clock: new FixedClock(now),
  };
}
