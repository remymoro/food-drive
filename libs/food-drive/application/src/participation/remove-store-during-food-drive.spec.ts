import {
  Reason,
  Signature,
  StoreParticipation,
  Weighing,
  WeighingLines,
  type FoodDriveStatus,
} from '@food-drive/food-drive-domain';
import { describe, expect, it } from 'vitest';
import {
  AddStoreDuringFoodDrive,
  CompleteCenter,
  RemoveStoreDuringFoodDrive,
  RequestClosure,
} from '../index.js';
import { InMemoryEventBus, surveySetup } from '../testing/index.js';

const foodDriveId = 'drive-2027';

/** store-1 and store-2 belong to center-1, store-3 to center-2; all participate. */
async function setup(status: FoodDriveStatus = 'running') {
  const {
    transaction,
    foodDrives,
    participations,
    weighings,
    progresses,
    directory,
    clock,
  } = await surveySetup(
    { status, now: '2027-02-20T10:00:00Z' },
  );
  const answered = Signature.create('manager-1', new Date('2027-01-12T10:00:00Z'));
  for (const [storeId, managingCenterId] of [
    ['store-1', 'center-1'],
    ['store-2', 'center-1'],
    ['store-3', 'center-2'],
  ] as const) {
    const store = StoreParticipation.open({ foodDriveId, storeId, managingCenterId });
    store.answer(true, answered);
    await participations.save(store);
  }
  const events = new InMemoryEventBus();
  const requestClosure = new RequestClosure(foodDrives, participations, progresses);
  events.subscribe('center-completed', requestClosure);
  events.subscribe('store-removed', requestClosure);
  const remover = new RemoveStoreDuringFoodDrive(
    transaction,
    foodDrives,
    participations,
    weighings,
    clock,
    events,
  );
  const add = new AddStoreDuringFoodDrive(
    transaction,
    foodDrives,
    participations,
    progresses,
    directory,
    clock,
    events,
  );
  const complete = new CompleteCenter(
    transaction,
    foodDrives,
    participations,
    progresses,
    weighings,
    directory,
    clock,
    events,
  );
  const command = {
    foodDriveId,
    storeId: 'store-1',
    reason: 'The store closed for works',
    removedBy: 'admin-1',
  };
  return {
    weighings,
    command,
    add,
    events,
    remove: (change: Partial<typeof command> = {}) => remover.execute({ ...command, ...change }),
    done: (centerId: string) =>
      complete.execute({ foodDriveId, centerId, reason: 'Nothing', completedBy: 'account' }),
    weighing: () =>
      Weighing.record({
        id: 'weighing-1',
        foodDriveId,
        storeId: 'store-1',
        centerId: 'center-1',
        number: 1,
        lines: WeighingLines.create([{
            product: { id: 'beans', code: 'B1', familyId: 'canned' },
            kilograms: 12.5,
          },
        ]),
        signature: answered,
      }),
    progress: (centerId: string) => progresses.find(foodDriveId, centerId),
    store: (storeId = 'store-1') => participations.find(foodDriveId, storeId),
    drive: async () => (await foodDrives.findById(foodDriveId))?.toSnapshot(),
  };
}

describe('RemoveStoreDuringFoodDrive', () => {
  it('takes a store out, and keeps the date, the reason and the earlier answer', async () => {
    const { remove, store } = await setup();

    await remove();

    expect((await store())?.status).toBe('declines');
    expect((await store())?.toSnapshot().history).toEqual([
      expect.objectContaining({ type: 'answered', participates: true }),
      {
        type: 'removed',
        reason: 'The store closed for works',
        by: 'admin-1',
        at: '2027-02-20T10:00:00.000Z',
      },
    ]);
  });

  it('refuses a store that has a weighing', async () => {
    const { weighings, weighing, remove, store } = await setup();
    await weighings.save(weighing());

    await expect(remove()).rejects.toMatchObject({ code: 'store-with-weighing' });
    expect((await store())?.toSnapshot().history).toHaveLength(1);
  });

  it('accepts a store whose only weighing was cancelled', async () => {
    const { weighings, weighing, remove, store } = await setup();
    const mistake = weighing();
    mistake.cancel(
      Reason.create('Wrong store'),
      Signature.create('center-1-account', new Date('2027-02-19T10:00:00Z')),
    );
    await weighings.save(mistake);

    await remove();

    expect((await store())?.status).toBe('declines');
  });

  it('refuses the last participating store of the food drive', async () => {
    const { remove, store } = await setup();
    await remove();
    await remove({ storeId: 'store-2' });

    await expect(remove({ storeId: 'store-3' })).rejects.toMatchObject({
      code: 'food-drive-without-store',
    });
    expect((await store('store-3'))?.status).toBe('participates');
  });

  it.each([
    ['a missing reason', { reason: ' ' }, 'reason-required'],
    ['a missing author', { removedBy: ' ' }, 'signature-author-required'],
    ['a store unknown to the food drive', { storeId: 'store-9' }, 'store-not-participating'],
  ])('refuses %s', async (_, change, code) => {
    const { remove, store } = await setup();

    await expect(remove(change)).rejects.toMatchObject({ code });
    expect((await store())?.toSnapshot().history).toHaveLength(1);
  });

  it('refuses a store already removed', async () => {
    const { remove, store } = await setup();
    await remove();

    await expect(remove()).rejects.toMatchObject({ code: 'store-not-participating' });
    expect((await store())?.toSnapshot().history).toHaveLength(2);
  });

  it.each(['preparation', 'finished'] as const)('refuses a food drive in %s', async (status) => {
    const { remove, store } = await setup(status);

    await expect(remove()).rejects.toMatchObject({ code: 'food-drive-not-running' });
    expect((await store())?.toSnapshot().history).toHaveLength(1);
  });

  it('can be undone by adding the store again', async () => {
    const { add, remove, store } = await setup();
    await remove();

    await add.execute({
      foodDriveId,
      storeId: 'store-1',
      reason: 'The works are over',
      addedBy: 'admin-1',
    });

    expect((await store())?.status).toBe('participates');
  });

  it('can be undone even if the center was done and has no other store', async () => {
    const { add, remove, done, store, progress, events, drive } = await setup();
    await done('center-2');
    await remove({ storeId: 'store-3' });
    await done('center-1');
    expect((await drive())?.closureRequested).toBe(true);

    await add.execute({
      foodDriveId,
      storeId: 'store-3',
      reason: 'Removed by mistake',
      addedBy: 'admin-1',
    });

    expect((await store('store-3'))?.status).toBe('participates');
    expect((await progress('center-2'))?.toSnapshot().history).toEqual([
      expect.objectContaining({ type: 'completed' }),
      {
        type: 'reopened',
        reason: 'Removed by mistake',
        by: 'admin-1',
        at: '2027-02-20T10:00:00.000Z',
      },
    ]);
    expect(events.published().at(-1)).toMatchObject({
      type: 'center-reopened',
      centerId: 'center-2',
    });
    expect((await drive())?.closureRequested).toBeUndefined();

    await done('center-2');
    expect((await drive())?.closureRequested).toBe(true);
  });

  it('still asks to reopen a done center that kept another store', async () => {
    const { add, remove, done, store, progress } = await setup();
    await done('center-1');
    await remove();

    await expect(
      add.execute({ foodDriveId, storeId: 'store-1', reason: 'A mistake', addedBy: 'admin-1' }),
    ).rejects.toMatchObject({ code: 'center-entry-completed' });
    expect((await store())?.status).toBe('declines');
    expect((await progress('center-1'))?.toSnapshot().history).toHaveLength(1);
  });

  it('requests the closure when the only late center has no store left', async () => {
    const { remove, done, drive } = await setup();
    await done('center-1');
    expect((await drive())?.closureRequested).toBeUndefined();

    await remove({ storeId: 'store-3' });

    expect((await drive())?.closureRequested).toBe(true);
  });

  it('requests nothing while a center is still late', async () => {
    const { remove, drive } = await setup();

    await remove();

    expect((await drive())?.closureRequested).toBeUndefined();
  });
});
