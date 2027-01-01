import { SequentialIds } from '@food-drive/shared-application/testing';
import { expect, it } from 'vitest';
import {
  InMemoryCenterProgressRepository,
  InMemoryDirectory,
  InMemoryFoodDriveCatalogRepository,
  InMemoryFoodDriveRepository,
  InMemoryFoodDriveTransaction,
  InMemoryNotificationRepository,
  InMemoryStoreListValidationRepository,
  InMemoryStoreParticipationRepository,
  InMemoryWeighingRepository,
  playWholeFoodDrive,
} from './testing/index.js';
import { wireApplication } from './wire-application.js';

it('runs a whole food drive in memory', async () => {
  let now = '';
  const notifications = new InMemoryNotificationRepository();
  const adapters = {
    transaction: new InMemoryFoodDriveTransaction(),
    drives: new InMemoryFoodDriveRepository(),
    stores: new InMemoryStoreParticipationRepository(),
    lists: new InMemoryStoreListValidationRepository(),
    catalogs: new InMemoryFoodDriveCatalogRepository(),
    weighings: new InMemoryWeighingRepository(),
    progresses: new InMemoryCenterProgressRepository(),
    notifications,
    directory: new InMemoryDirectory(['north', 'south', 'east'])
      .attach('market', 'north')
      .attach('corner', 'north')
      .attach('plaza', 'south')
      .attach('shop', 'east'),
    ids: new SequentialIds('drive'),
    clock: { now: () => new Date(now) },
  };

  await playWholeFoodDrive({
    expect,
    open: async (instant) => {
      now = instant;
      return { ...adapters, ...wireApplication(adapters) };
    },
    at: (instant) => {
      now = instant;
    },
    changeBeans: async () =>
      adapters.directory.changeProduct({ id: 'beans', code: 'B2', familyId: 'vegetables' }),
    notifiedCenters: async () => notifications.all().map(({ centerId }) => centerId),
  });
});
