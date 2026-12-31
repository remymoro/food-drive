import { FoodDrive, type FoodDriveStatus } from '@food-drive/food-drive-domain';
import { FixedClock } from '@food-drive/shared-application/testing';
import { describe, expect, it } from 'vitest';
import { DeclareStoreParticipation } from './index.js';
import {
  InMemoryCenterStoreListRepository,
  InMemoryDirectory,
  InMemoryFoodDriveRepository,
} from './testing/index.js';

const command = {
  foodDriveId: 'drive-2027',
  centerId: 'center-1',
  storeId: 'store-1',
  participates: true,
  declaredBy: 'manager-1',
};

async function setup({ status = 'preparation' as FoodDriveStatus } = {}) {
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
  const storeLists = new InMemoryCenterStoreListRepository();
  const directory = new InMemoryDirectory()
    .attach('store-1', 'center-1')
    .attach('store-2', 'center-1')
    .attach('store-3', 'center-2');
  const clock = new FixedClock('2027-01-12T10:00:00Z');
  const declare = new DeclareStoreParticipation(foodDrives, storeLists, directory, clock);
  return { storeLists, declare };
}

describe('DeclareStoreParticipation', () => {
  it('keeps the answers of a center, each with its author and the time of the clock', async () => {
    const { storeLists, declare } = await setup();

    await declare.execute(command);
    await declare.execute({ ...command, storeId: 'store-2', participates: false });

    const signature = { by: 'manager-1', at: '2027-01-12T10:00:00.000Z' };
    const list = await storeLists.find('drive-2027', 'center-1');
    expect(list?.toSnapshot().answers).toEqual([
      { storeId: 'store-1', participates: true, signature },
      { storeId: 'store-2', participates: false, signature },
    ]);
  });

  it.each([
    ['of another center', 'store-3'],
    ['that does not exist', 'unknown'],
  ])('refuses a store %s', async (_, storeId) => {
    const { storeLists, declare } = await setup();

    await expect(declare.execute({ ...command, storeId })).rejects.toMatchObject({
      code: 'store-not-in-center',
    });
    expect(await storeLists.find('drive-2027', 'center-1')).toBeUndefined();
  });

  it('is only possible during the preparation', async () => {
    const { declare } = await setup({ status: 'running' });

    await expect(declare.execute(command)).rejects.toMatchObject({
      code: 'food-drive-not-in-preparation',
    });
  });

  it('refuses an unknown food drive', async () => {
    const { declare } = await setup();

    await expect(declare.execute({ ...command, foodDriveId: 'unknown' })).rejects.toMatchObject({
      code: 'food-drive-not-found',
    });
  });
});
