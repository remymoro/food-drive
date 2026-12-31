import { Signature, StoreParticipation } from '@food-drive/food-drive-domain';
import { describe, expect, it } from 'vitest';
import {
  CompleteCenter,
  FinishFoodDrive,
  ForceCenterCompletion,
  ReopenCenter,
} from './index.js';
import { surveySetup } from './testing/index.js';

/** store-1 belongs to center-1 and store-3 to center-2; both participate. */
async function setup(status: 'preparation' | 'running' | 'finished' = 'running') {
  const { foodDrives, participations, progresses, weighings, directory, clock } = await surveySetup(
    { status, now: '2027-03-16T10:00:00Z' },
  );
  for (const [storeId, managingCenterId] of [
    ['store-1', 'center-1'],
    ['store-3', 'center-2'],
  ] as const) {
    const store = StoreParticipation.open({ foodDriveId: 'drive-2027', storeId, managingCenterId });
    store.answer(true, Signature.create('manager-1', new Date('2027-01-12T10:00:00Z')));
    await participations.save(store);
  }
  const complete = new CompleteCenter(
    foodDrives,
    participations,
    progresses,
    weighings,
    directory,
    clock,
  );
  const force = new ForceCenterCompletion(
    foodDrives,
    participations,
    progresses,
    directory,
    clock,
  );
  const reopen = new ReopenCenter(foodDrives, progresses, clock);
  const done = (centerId: string) =>
    complete.execute({
      foodDriveId: 'drive-2027',
      centerId,
      reason: 'Nothing left',
      completedBy: 'account',
    });
  const finish = new FinishFoodDrive(foodDrives, participations, progresses);
  const saved = async () => (await foodDrives.findById('drive-2027'))?.status;
  return { finish, saved, done, force, reopen };
}

describe('FinishFoodDrive', () => {
  it('finishes a food drive once every participating center is done', async () => {
    const { finish, saved, done } = await setup();
    await done('center-1');
    await done('center-2');

    await finish.execute('drive-2027');

    expect(await saved()).toBe('finished');
  });

  it('is blocked by a single late center', async () => {
    const { finish, saved, done } = await setup();
    await done('center-1');

    await expect(finish.execute('drive-2027')).rejects.toMatchObject({
      code: 'centers-not-completed',
    });
    expect(await saved()).toBe('running');
  });

  it('counts a center whose end the administrator forced', async () => {
    const { finish, saved, done, force } = await setup();
    await done('center-1');
    await force.execute({ foodDriveId: 'drive-2027', centerId: 'center-2', forcedBy: 'admin-1' });

    await finish.execute('drive-2027');

    expect(await saved()).toBe('finished');
  });

  it('is blocked by a reopened center', async () => {
    const { finish, saved, done, reopen } = await setup();
    await done('center-1');
    await done('center-2');
    await reopen.execute({
      foodDriveId: 'drive-2027',
      centerId: 'center-2',
      reason: 'A forgotten pallet',
      reopenedBy: 'admin-1',
    });

    await expect(finish.execute('drive-2027')).rejects.toMatchObject({
      code: 'centers-not-completed',
    });
    expect(await saved()).toBe('running');
  });

  it.each(['preparation', 'finished'] as const)('refuses a food drive in %s', async (status) => {
    const { finish, saved } = await setup(status);

    await expect(finish.execute('drive-2027')).rejects.toMatchObject({
      code: 'food-drive-not-running',
    });
    expect(await saved()).toBe(status);
  });

  it('refuses an unknown food drive', async () => {
    const { finish } = await setup();

    await expect(finish.execute('unknown')).rejects.toMatchObject({
      code: 'food-drive-not-found',
    });
  });
});
