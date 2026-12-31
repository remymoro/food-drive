import { Signature, StoreParticipation } from '@food-drive/food-drive-domain';
import { describe, expect, it, vi } from 'vitest';
import {
  ApproveClosure,
  CancelClosureRequest,
  CompleteCenter,
  ForceCenterCompletion,
  ReopenCenter,
  RequestClosure,
} from './index.js';
import { InMemoryEventBus, InMemoryStoreParticipationRepository, surveySetup } from './testing/index.js';

const APPROVE = { foodDriveId: 'drive-2027', approvedBy: 'admin-1' };

/** store-1 belongs to center-1 and store-3 to center-2; both participate. */
async function setup(status: 'preparation' | 'running' | 'finished' = 'running') {
  const {
    transaction,
    foodDrives,
    participations,
    progresses,
    weighings,
    directory,
    clock,
  } = await surveySetup(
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
    transaction,
    foodDrives,
    participations,
    progresses,
    weighings,
    directory,
    clock,
    events,
  );
  const force = new ForceCenterCompletion(
    transaction,
    foodDrives,
    participations,
    progresses,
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
  const done = (centerId: string) =>
    complete.execute({
      foodDriveId: 'drive-2027',
      centerId,
      reason: 'Nothing left',
      completedBy: 'account',
    });
  const approve = new ApproveClosure(transaction, foodDrives, participations, progresses, clock);
  const drive = async () => (await foodDrives.findById('drive-2027'))?.toSnapshot();
  const saved = async () => (await drive())?.status;
  const requested = async () => (await drive())?.closureRequested ?? false;
  /** Adds a participating store, or one whose answer is no. */
  const answer = async (storeId: string, managingCenterId: string, participates: boolean) => {
    const store = StoreParticipation.open({ foodDriveId: 'drive-2027', storeId, managingCenterId });
    store.answer(participates, Signature.create('manager-1', new Date('2027-01-12T10:00:00Z')));
    await participations.save(store);
  };
  /** Checks that a refused approval writes nothing at all. */
  const refusesApproval = async (code: string, command = APPROVE) => {
    const before = await drive();
    const save = vi.spyOn(foodDrives, 'save');
    await expect(approve.execute(command)).rejects.toMatchObject({ code });
    expect(save).not.toHaveBeenCalled();
    expect(await drive()).toEqual(before);
    save.mockRestore();
  };
  return {
    foodDrives,
    participations,
    progresses,
    events,
    answer,
    refusesApproval,
    drive,
    approve,
    saved,
    requested,
    done,
    force,
    reopen,
  };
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

    await approve.execute(APPROVE);

    expect(await saved()).toBe('finished');
  });

  it('cannot be approved while a single center is late', async () => {
    const { done, refusesApproval } = await setup();
    await done('center-1');

    await refusesApproval('closure-not-requested');
  });

  it('is cancelled by a reopening, then requested again', async () => {
    const { refusesApproval, requested, done, reopen } = await setup();
    await done('center-1');
    await done('center-2');

    await reopen.execute(REOPEN);

    expect(await requested()).toBe(false);
    await refusesApproval('closure-not-requested');

    await done('center-2');
    expect(await requested()).toBe(true);
  });

  it('checks the centers again when approved', async () => {
    const { participations, refusesApproval, done } = await setup();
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

    await refusesApproval('centers-not-completed');
  });

  it.each(['preparation', 'finished'] as const)(
    'cannot be approved for a food drive in %s',
    async (status) => {
      const { refusesApproval } = await setup(status);

      await refusesApproval('food-drive-not-running');
    },
  );

  it('cannot be approved by nobody', async () => {
    const { done, refusesApproval } = await setup();
    await done('center-1');
    await done('center-2');

    await refusesApproval('signature-author-required', { ...APPROVE, approvedBy: ' ' });
  });

  it('cannot be approved for an unknown food drive', async () => {
    const { approve } = await setup();

    await expect(approve.execute({ ...APPROVE, foodDriveId: 'unknown' })).rejects.toMatchObject({
      code: 'food-drive-not-found',
    });
  });
});

describe('the centers that count for the closure', () => {
  it('leave out a center without a participating store', async () => {
    const { answer, requested, done } = await setup();
    await answer('store-4', 'center-3', false);

    await done('center-1');
    await done('center-2');

    expect(await requested()).toBe(true);
  });

  it('are counted once, whatever their number of stores', async () => {
    const { answer, events, approve, saved, done } = await setup();
    await answer('store-2', 'center-1', true);

    await done('center-1');
    await done('center-2');
    await approve.execute(APPROVE);

    expect(events.published().filter((event) => event.type === 'center-completed')).toHaveLength(2);
    expect(await saved()).toBe('finished');
  });

  it('must be at least one, even if the closure was already requested', async () => {
    const { answer, done, refusesApproval } = await setup();
    await done('center-1');
    await done('center-2');
    await answer('store-1', 'center-1', false);
    await answer('store-3', 'center-2', false);

    await refusesApproval('centers-not-completed');
  });

  it('do not request a closure when there is none', async () => {
    const { foodDrives, progresses, requested } = await setup();
    const none = new InMemoryStoreParticipationRepository();
    const listener = new RequestClosure(foodDrives, none, progresses);

    await listener.handle({
      type: 'center-completed',
      foodDriveId: 'drive-2027',
      centerId: 'center-1',
      at: '2027-03-16T10:00:00.000Z',
    });

    expect(await requested()).toBe(false);
  });
});

describe('an approved closure', () => {
  it('records who approved it and when, and leaves no request behind', async () => {
    const { approve, drive, done } = await setup();
    await done('center-1');
    await done('center-2');

    await approve.execute(APPROVE);

    expect(await drive()).toEqual({
      id: 'drive-2027',
      name: 'Collecte 2027',
      startDay: '2027-02-05',
      endDay: '2027-03-15',
      status: 'finished',
      closureHistory: [{ type: 'closed', by: 'admin-1', at: '2027-03-16T10:00:00.000Z' }],
    });
  });

  it('cannot be approved twice', async () => {
    const { approve, done, refusesApproval } = await setup();
    await done('center-1');
    await done('center-2');
    await approve.execute(APPROVE);

    await refusesApproval('food-drive-not-running');
  });
});

describe('the food drive', () => {
  it('is not saved when a reopening has no request to cancel', async () => {
    const { foodDrives, done, reopen } = await setup();
    await done('center-2');
    const save = vi.spyOn(foodDrives, 'save');

    await reopen.execute(REOPEN);

    expect(save).not.toHaveBeenCalled();
  });
});

describe('a closure request that was lost on the way', () => {
  it('comes back when the center is reopened and done again', async () => {
    const { foodDrives, requested, done, reopen } = await setup();
    await done('center-1');
    // The center is saved, then the listener fails to save the request.
    vi.spyOn(foodDrives, 'save').mockRejectedValueOnce(new Error('storage unavailable'));
    await expect(done('center-2')).rejects.toThrow('storage unavailable');
    expect(await requested()).toBe(false);

    await reopen.execute(REOPEN);
    await done('center-2');

    expect(await requested()).toBe(true);
  });
});
