import { Signature, StoreParticipation } from '@food-drive/food-drive-domain';
import { describe, expect, it } from 'vitest';
import {
  ApproveClosure,
  CancelClosureRequest,
  CompleteCenter,
  ForceCenterCompletion,
  ReopenCenter,
  RequestClosure,
} from './index.js';
import { InMemoryEventBus, surveySetup } from './testing/index.js';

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
  const events = new InMemoryEventBus();
  events.subscribe('center-completed', new RequestClosure(foodDrives, participations, progresses));
  events.subscribe('center-reopened', new CancelClosureRequest(foodDrives));
  const complete = new CompleteCenter(
    foodDrives,
    participations,
    progresses,
    weighings,
    directory,
    clock,
    events,
  );
  const force = new ForceCenterCompletion(
    foodDrives,
    participations,
    progresses,
    directory,
    clock,
    events,
  );
  const reopen = new ReopenCenter(foodDrives, progresses, clock, events);
  const done = (centerId: string) =>
    complete.execute({
      foodDriveId: 'drive-2027',
      centerId,
      reason: 'Nothing left',
      completedBy: 'account',
    });
  const approve = new ApproveClosure(foodDrives, participations, progresses);
  const drive = async () => (await foodDrives.findById('drive-2027'))?.toSnapshot();
  const saved = async () => (await drive())?.status;
  const requested = async () => (await drive())?.closureRequested ?? false;
  return { participations, approve, saved, requested, done, force, reopen };
}

const FORCE = { foodDriveId: 'drive-2027', centerId: 'center-2', forcedBy: 'admin-1' };
const REOPEN = {
  foodDriveId: 'drive-2027',
  centerId: 'center-2',
  reason: 'A forgotten pallet',
  reopenedBy: 'admin-1',
};

describe('the closure of a food drive', () => {
  it('is requested when the last participating center is done, not before', async () => {
    const { saved, requested, done } = await setup();

    await done('center-1');
    expect(await requested()).toBe(false);

    await done('center-2');
    expect(await requested()).toBe(true);
    expect(await saved()).toBe('running');
  });

  it('is requested when the last end is forced', async () => {
    const { requested, done, force } = await setup();
    await done('center-1');

    await force.execute(FORCE);

    expect(await requested()).toBe(true);
  });

  it('finishes the food drive once approved', async () => {
    const { approve, saved, done } = await setup();
    await done('center-1');
    await done('center-2');

    await approve.execute('drive-2027');

    expect(await saved()).toBe('finished');
  });

  it('cannot be approved while a single center is late', async () => {
    const { approve, saved, done } = await setup();
    await done('center-1');

    await expect(approve.execute('drive-2027')).rejects.toMatchObject({
      code: 'closure-not-requested',
    });
    expect(await saved()).toBe('running');
  });

  it('is cancelled by a reopening, then requested again', async () => {
    const { approve, saved, requested, done, reopen } = await setup();
    await done('center-1');
    await done('center-2');

    await reopen.execute(REOPEN);

    expect(await requested()).toBe(false);
    await expect(approve.execute('drive-2027')).rejects.toMatchObject({
      code: 'closure-not-requested',
    });
    expect(await saved()).toBe('running');

    await done('center-2');
    expect(await requested()).toBe(true);
  });

  it('checks the centers again when approved', async () => {
    const { participations, approve, saved, done } = await setup();
    await done('center-1');
    await done('center-2');
    // A center joins after the request, and is not done.
    const late = StoreParticipation.open({
      foodDriveId: 'drive-2027',
      storeId: 'store-4',
      managingCenterId: 'center-3',
    });
    late.answer(true, Signature.create('admin-1', new Date('2027-03-16T11:00:00Z')));
    await participations.save(late);

    await expect(approve.execute('drive-2027')).rejects.toMatchObject({
      code: 'centers-not-completed',
    });
    expect(await saved()).toBe('running');
  });

  it.each(['preparation', 'finished'] as const)(
    'cannot be approved for a food drive in %s',
    async (status) => {
      const { approve, saved } = await setup(status);

      await expect(approve.execute('drive-2027')).rejects.toMatchObject({
        code: 'food-drive-not-running',
      });
      expect(await saved()).toBe(status);
    },
  );

  it('cannot be approved for an unknown food drive', async () => {
    const { approve } = await setup();

    await expect(approve.execute('unknown')).rejects.toMatchObject({
      code: 'food-drive-not-found',
    });
  });
});
