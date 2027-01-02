import { Signature, StoreParticipation, type FoodDriveStatus } from '@food-drive/food-drive-domain';
import { SequentialIds } from '@food-drive/shared-application/testing';
import { describe, expect, it, vi } from 'vitest';
import {
  AddStoreDuringFoodDrive,
  ApproveClosure,
  CancelClosureRequest,
  CompleteCenter,
  RecordWeighing,
  ReopenCenter,
  ReopenFoodDrive,
  RequestClosure,
} from '../index.js';
import { InMemoryEventBus, surveySetup } from '../testing/index.js';

const foodDriveId = 'drive-2027';
const REOPEN = { foodDriveId, reason: 'Forgotten parcels', reopenedBy: 'admin-1' };
const AFTER = '2027-03-20T10:00:00Z';

async function setup({ status = 'running' as FoodDriveStatus, now = AFTER } = {}) {
  const {
    transaction,
    foodDrives,
    participations,
    progresses,
    weighings,
    directory,
    catalogs,
    clock,
  } = await surveySetup(
    { status, now },
  );
  for (const [storeId, managingCenterId] of [
    ['store-1', 'center-1'],
    ['store-3', 'center-2'],
  ] as const) {
    const store = StoreParticipation.open({ foodDriveId, storeId, managingCenterId });
    store.answer(true, Signature.create('manager-1', new Date('2027-01-12T10:00:00Z')));
    await participations.save(store);
  }
  directory.attach('store-4', 'center-3');
  const events = new InMemoryEventBus();
  events.subscribe('center-completed', new RequestClosure(foodDrives, participations, progresses));
  events.subscribe('center-reopened', new CancelClosureRequest(foodDrives));
  const complete = new CompleteCenter(
    transaction,
    foodDrives,
    participations,
    progresses,
    weighings,
    clock,
    events,
  );
  const approval = new ApproveClosure(
    transaction,
    foodDrives,
    participations,
    progresses,
    directory,
    clock,
  );
  const centers = new ReopenCenter(
    transaction,
    foodDrives,
    participations,
    progresses,
    clock,
    events,
  );
  const ids = new SequentialIds('weighing');
  const weighing = new RecordWeighing(
    transaction,
    foodDrives,
    participations,
    weighings,
    progresses,
    catalogs,
    clock,
  );
  const stores = new AddStoreDuringFoodDrive(
    transaction,
    foodDrives,
    participations,
    progresses,
    directory,
    clock, events);
  const done = (centerId: string) =>
    complete.execute({ foodDriveId, centerId, reason: 'Nothing left', completedBy: 'account' });
  const approve = () => approval.execute({ foodDriveId, approvedBy: 'admin-1' });
  return {
    foodDrives,
    directory,
    participations,
    weighings,
    reopen: new ReopenFoodDrive(transaction, foodDrives, clock),
    done,
    approve,
    /** Both centers are done and the closure is approved. */
    close: async () => {
      await done('center-1');
      await done('center-2');
      await approve();
    },
    reopenCenter: (centerId: string) =>
      centers.execute({ foodDriveId, centerId, reason: 'Late parcels', reopenedBy: 'admin-1' }),
    weigh: (centerId: string, storeId: string) =>
      weighing.execute({
        weighingId: ids.next(),
        foodDriveId,
        centerId,
        storeId,
        lines: [{ productId: 'beans', kilograms: 12.5 }],
        recordedBy: 'account',
      }),
    addStore: (storeId: string) =>
      stores.execute({ foodDriveId, storeId, reason: 'Forgotten store', addedBy: 'admin-1' }),
    drive: async () => (await foodDrives.findById(foodDriveId))?.toSnapshot(),
  };
}

describe('the stores that never answered', () => {
  const silentIn = async ({ participations }: Awaited<ReturnType<typeof setup>>) =>
    (await participations.findByFoodDrive(foodDriveId))
      .filter(({ status }) => status === 'unanswered')
      .map(({ storeId, managingCenterId }) => `${storeId}@${managingCenterId}`)
      .sort();

  it('are written down at the closure, with their center of that day', async () => {
    const world = await setup();
    expect(await silentIn(world)).toEqual([]);

    await world.close();

    expect(await silentIn(world)).toEqual(['store-2@center-1', 'store-4@center-3']);
  });

  it('do not change with the directory, even once the food drive is corrected', async () => {
    const world = await setup();
    await world.close();
    world.directory.attach('store-4', 'center-1').attach('store-5', 'center-2');

    await world.reopen.execute(REOPEN);
    await world.approve();

    expect(await silentIn(world)).toEqual(['store-2@center-1', 'store-4@center-3']);
  });
});

describe('ReopenFoodDrive', () => {
  it('puts a finished food drive in correction, and keeps the reason', async () => {
    const { close, reopen, drive } = await setup();
    await close();

    await reopen.execute(REOPEN);

    expect(await drive()).toMatchObject({
      status: 'correcting',
      closureHistory: [
        { type: 'closed', by: 'admin-1', at: '2027-03-20T10:00:00.000Z' },
        {
          type: 'reopened',
          reason: 'Forgotten parcels',
          by: 'admin-1',
          at: '2027-03-20T10:00:00.000Z',
        },
      ],
    });
  });

  it('lets one center correct its entries, then closes again', async () => {
    const { weighings, close, reopen, reopenCenter, weigh, done, approve, drive } = await setup();
    await close();
    await reopen.execute(REOPEN);

    await reopenCenter('center-1');
    await weigh('center-1', 'store-1');
    await expect(approve()).rejects.toMatchObject({ code: 'closure-not-requested' });
    await done('center-1');
    await approve();

    expect(weighings.all()).toHaveLength(1);
    const closed = await drive();
    expect(closed?.status).toBe('finished');
    expect(closed?.closureHistory?.map(({ type }) => type)).toEqual([
      'closed',
      'reopened',
      'closed',
    ]);
  });

  it('keeps the other centers closed', async () => {
    const { weighings, close, reopen, reopenCenter, weigh } = await setup();
    await close();
    await reopen.execute(REOPEN);
    await reopenCenter('center-1');

    await expect(weigh('center-2', 'store-3')).rejects.toMatchObject({
      code: 'food-drive-entry-closed',
    });
    expect(weighings.all()).toEqual([]);
  });

  it('opens the entries to reopened centers only, even before the last day', async () => {
    const { weighings, close, reopen, addStore, weigh, reopenCenter } = await setup({
      now: '2027-03-01T10:00:00Z',
    });
    await close();
    await reopen.execute(REOPEN);
    await expect(addStore('store-2')).rejects.toMatchObject({ code: 'center-entry-completed' });

    await reopenCenter('center-1');
    await addStore('store-2');
    await weigh('center-1', 'store-2');

    expect(weighings.all()).toHaveLength(1);
  });

  it('lets a center that took no part weigh a forgotten store', async () => {
    const { weighings, close, reopen, addStore, weigh, reopenCenter, done, approve, drive } =
      await setup();
    await close();
    await reopen.execute(REOPEN);

    await addStore('store-4');
    await expect(weigh('center-3', 'store-4')).rejects.toMatchObject({
      code: 'food-drive-entry-closed',
    });
    await reopenCenter('center-3');
    await weigh('center-3', 'store-4');
    await done('center-3');
    await approve();

    expect(weighings.all()).toHaveLength(1);
    expect((await drive())?.status).toBe('finished');
  });

  it('can be closed again at once when it was a mistake', async () => {
    const { close, reopen, approve, drive } = await setup();
    await close();
    await reopen.execute(REOPEN);

    await approve();

    expect((await drive())?.status).toBe('finished');
  });

  it('can happen again after a second closure', async () => {
    const { close, reopen, approve, drive } = await setup();
    await close();
    await reopen.execute(REOPEN);
    await approve();

    await reopen.execute({ ...REOPEN, reason: 'One more mistake' });

    const snapshot = await drive();
    expect(snapshot?.status).toBe('correcting');
    expect(snapshot?.closureHistory).toHaveLength(4);
  });

  it.each([
    ['a reason', { reason: ' ' }, 'reason-required'],
    ['an author', { reopenedBy: ' ' }, 'signature-author-required'],
  ])('requires %s', async (_, missing, code) => {
    const { foodDrives, close, reopen, drive } = await setup();
    await close();
    const before = await drive();
    const save = vi.spyOn(foodDrives, 'save');

    await expect(reopen.execute({ ...REOPEN, ...missing })).rejects.toMatchObject({ code });
    expect(save).not.toHaveBeenCalled();
    expect(await drive()).toEqual(before);
  });

  it.each(['preparation', 'running', 'correcting'] as const)(
    'refuses a food drive that is not finished: %s',
    async (status) => {
      const { foodDrives, reopen, drive } = await setup({ status });
      const before = await drive();
      const save = vi.spyOn(foodDrives, 'save');

      await expect(reopen.execute(REOPEN)).rejects.toMatchObject({
        code: 'food-drive-not-finished',
      });
      expect(save).not.toHaveBeenCalled();
      expect(await drive()).toEqual(before);
    },
  );

  it('refuses an unknown food drive', async () => {
    const { reopen } = await setup();

    await expect(reopen.execute({ ...REOPEN, foodDriveId: 'unknown' })).rejects.toMatchObject({
      code: 'food-drive-not-found',
    });
  });
});

describe('a food drive in correction', () => {
  it('refuses a center that was never done, even before the last day', async () => {
    const { weighings, weigh } = await setup({
      status: 'correcting',
      now: '2027-03-01T10:00:00Z',
    });

    await expect(weigh('center-1', 'store-1')).rejects.toMatchObject({
      code: 'food-drive-entry-closed',
    });
    expect(weighings.all()).toEqual([]);
  });
});
