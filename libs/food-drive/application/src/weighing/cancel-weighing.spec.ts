import {
  FoodDrive,
  Signature,
  StoreParticipation,
  type FoodDriveStatus,
} from '@food-drive/food-drive-domain';
import { describe, expect, it } from 'vitest';
import { CancelWeighing, CompleteCenter, RecordWeighing, ReopenCenter } from '../index.js';
import { InMemoryEventBus, surveySetup } from '../testing/index.js';

const foodDriveId = 'drive-2027';
const CENTER = { role: 'center', centerId: 'center-1' } as const;
const ADMINISTRATOR = { role: 'administrator' } as const;

/** weighing-1 was recorded by center-1 for store-1. */
async function setup() {
  const {
    transaction,
    foodDrives,
    participations,
    weighings,
    progresses,
    directory,
    catalogs,
    clock,
  } = await surveySetup(
    { status: 'running', now: '2027-02-20T10:00:00Z' },
  );
  const store = StoreParticipation.open({
    foodDriveId,
    storeId: 'store-1',
    managingCenterId: 'center-1',
  });
  store.answer(true, Signature.create('manager-1', new Date('2027-01-12T10:00:00Z')));
  await participations.save(store);
  const record = new RecordWeighing(
    transaction,
    foodDrives,
    participations,
    weighings,
    progresses,
    catalogs,
    clock,
  );
  const weigh = (weighingId: string) =>
    record.execute({
      weighingId,
      foodDriveId,
      centerId: 'center-1',
      storeId: 'store-1',
      lines: [{ productId: 'beans', kilograms: 12.5 }],
      recordedBy: 'center-1-account',
    });
  await weigh('weighing-1');
  const events = new InMemoryEventBus();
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
  const reopen = new ReopenCenter(
    transaction,
    foodDrives,
    participations,
    progresses,
    directory,
    clock,
    events,
  );
  return {
    weighings,
    weigh,
    cancel: new CancelWeighing(transaction, foodDrives, weighings, progresses, clock),
    command: {
      weighingId: 'weighing-1',
      reason: 'Entered for the wrong store',
      actor: CENTER,
      cancelledBy: 'center-1-account',
    },
    done: (reason?: string) =>
      complete.execute({
        foodDriveId,
        centerId: 'center-1',
        completedBy: 'center-1-account',
        ...(reason && { reason }),
      }),
    reopen: () =>
      reopen.execute({
        foodDriveId,
        centerId: 'center-1',
        reason: 'A mistake',
        reopenedBy: 'admin-1',
      }),
    put: async (status: FoodDriveStatus, endDay = '2027-03-15') => {
      const foodDrive = (await foodDrives.findById(foodDriveId)) as FoodDrive;
      await foodDrives.save(FoodDrive.restore({ ...foodDrive.toSnapshot(), status, endDay }));
    },
  };
}

describe('CancelWeighing', () => {
  it.each([
    ['its center', CENTER],
    ['the administrator', ADMINISTRATOR],
  ])('lets %s cancel a weighing, which stays visible', async (_, actor) => {
    const { weighings, cancel, command } = await setup();
    const [before] = structuredClone(weighings.all());

    await cancel.execute({ ...command, actor });

    expect(weighings.all()).toEqual([
      {
        ...before,
        cancellation: {
          reason: 'Entered for the wrong store',
          by: 'center-1-account',
          at: '2027-02-20T10:00:00.000Z',
        },
      },
    ]);
  });

  it('never gives its number again', async () => {
    const { weigh, cancel, command } = await setup();
    await cancel.execute(command);

    expect(await weigh('weighing-2')).toEqual({ id: 'weighing-2', number: 2 });
  });

  it('no longer counts it: a center without another weighing says why it is done', async () => {
    const { cancel, command, done } = await setup();
    await cancel.execute(command);

    await expect(done()).rejects.toMatchObject({ code: 'reason-required' });
    await done('Nothing was collected');
  });

  it.each([
    ['a missing reason', { reason: ' ' }, 'reason-required'],
    ['a missing author', { cancelledBy: ' ' }, 'signature-author-required'],
    ['an unknown weighing', { weighingId: 'unknown' }, 'weighing-not-found'],
    [
      'another center',
      { actor: { role: 'center', centerId: 'center-2' } as const },
      'weighing-of-another-center',
    ],
  ])('refuses %s', async (_, change, code) => {
    const { weighings, cancel, command } = await setup();
    const before = structuredClone(weighings.all());

    await expect(cancel.execute({ ...command, ...change })).rejects.toMatchObject({ code });
    expect(weighings.all()).toEqual(before);
  });

  it('refuses a weighing already cancelled, and keeps the first reason', async () => {
    const { weighings, cancel, command } = await setup();
    await cancel.execute(command);
    const before = structuredClone(weighings.all());

    await expect(cancel.execute({ ...command, reason: 'Again' })).rejects.toMatchObject({
      code: 'weighing-already-cancelled',
    });
    expect(weighings.all()).toEqual(before);
  });

  it.each([
    ['its center', CENTER],
    ['the administrator', ADMINISTRATOR],
  ])('asks %s to have a done center reopened first', async (_, actor) => {
    const { weighings, cancel, command, done, reopen } = await setup();
    await done();

    await expect(cancel.execute({ ...command, actor })).rejects.toMatchObject({
      code: 'center-entry-completed',
    });
    expect(weighings.all()[0]?.cancellation).toBeUndefined();

    await reopen();
    await cancel.execute({ ...command, actor });
    expect(weighings.all()[0]?.cancellation).toBeDefined();
  });

  it('refuses once the last day is over, until the center is reopened', async () => {
    const { weighings, cancel, command, put, reopen } = await setup();
    await put('running', '2027-02-19');

    await expect(cancel.execute(command)).rejects.toMatchObject({
      code: 'food-drive-entry-closed',
    });
    expect(weighings.all()[0]?.cancellation).toBeUndefined();

    await reopen();
    await cancel.execute(command);
    expect(weighings.all()[0]?.cancellation).toBeDefined();
  });

  it('refuses once the food drive is finished', async () => {
    const { weighings, cancel, command, put } = await setup();
    await put('finished');

    await expect(
      cancel.execute({ ...command, actor: ADMINISTRATOR }),
    ).rejects.toMatchObject({ code: 'food-drive-not-running' });
    expect(weighings.all()[0]?.cancellation).toBeUndefined();
  });
});
