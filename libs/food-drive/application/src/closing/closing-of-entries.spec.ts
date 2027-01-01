import { CenterProgress, Reason, Signature, StoreParticipation } from '@food-drive/food-drive-domain';
import { SequentialIds } from '@food-drive/shared-application/testing';
import { describe, expect, it } from 'vitest';
import {
  CompleteCenter,
  ForceCenterCompletion,
  RecordWeighing,
  ReopenCenter,
  type RecordWeighingCommand,
} from '../index.js';
import { InMemoryEventBus, surveySetup } from '../testing/index.js';

/** A running food drive whose last day is 15 March 2027, with one participating store. */
async function setup(now: string, status: 'preparation' | 'running' | 'finished' = 'running') {
  const {
    transaction,
    foodDrives,
    participations,
    directory,
    catalogs,
    weighings,
    progresses,
    clock,
  } = await surveySetup(
    { status, now },
  );
  // store-1 belongs to center-1, store-3 to center-2.
  for (const [storeId, managingCenterId] of [
    ['store-1', 'center-1'],
    ['store-3', 'center-2'],
  ] as const) {
    const store = StoreParticipation.open({
      foodDriveId: 'drive-2027',
      storeId,
      managingCenterId,
    });
    store.answer(true, Signature.create('manager-1', new Date('2027-01-12T10:00:00Z')));
    await participations.save(store);
  }
  const recorder = new RecordWeighing(
    transaction,
    foodDrives,
    participations,
    weighings,
    progresses,
    catalogs,
    clock,
  );
  const ids = new SequentialIds('weighing');
  /** Each call is a new weighing. */
  const record = {
    execute: (weighing: Omit<RecordWeighingCommand, 'weighingId'>) =>
      recorder.execute({ ...weighing, weighingId: ids.next() }),
  };
  const command = {
    foodDriveId: 'drive-2027',
    centerId: 'center-1',
    storeId: 'store-1',
    lines: [{ productId: 'beans', kilograms: 12.5 }],
    recordedBy: 'center-1-account',
  };
  const complete = new CompleteCenter(
    transaction,
    foodDrives,
    participations,
    progresses,
    weighings,
    directory,
    clock,
    new InMemoryEventBus(),
  );
  const completion = {
    foodDriveId: 'drive-2027',
    centerId: 'center-1',
    completedBy: 'center-1-account',
  };
  const reopen = new ReopenCenter(
    transaction,
    foodDrives,
    participations,
    progresses,
    directory,
    clock,
    new InMemoryEventBus(),
  );
  const reopening = {
    foodDriveId: 'drive-2027',
    centerId: 'center-1',
    reason: 'A forgotten pallet',
    reopenedBy: 'admin-1',
  };
  /** center-1 declared its entries done. */
  const completed = () => complete.execute({ ...completion, reason: 'Nothing left' });
  const force = new ForceCenterCompletion(
    transaction,
    foodDrives,
    participations,
    progresses,
    directory,
    clock,
    new InMemoryEventBus(),
  );
  const forcing = { foodDriveId: 'drive-2027', centerId: 'center-1', forcedBy: 'admin-1' };
  return {
    participations,
    force,
    forcing,
    weighings,
    progresses,
    record,
    command,
    complete,
    completion,
    completed,
    reopen,
    reopening,
  };
}

describe('the entries on the last evening', () => {
  it('are accepted at 23:59, Paris time', async () => {
    const { weighings, record, command } = await setup('2027-03-15T22:59:00Z');

    await record.execute(command);

    expect(weighings.all()).toHaveLength(1);
  });

  it('are closed at midnight, Paris time, while it is still the 15th in UTC', async () => {
    const { weighings, record, command } = await setup('2027-03-15T23:00:00Z');

    await expect(record.execute(command)).rejects.toMatchObject({
      code: 'food-drive-entry-closed',
    });
    expect(weighings.all()).toEqual([]);
  });
});

const DURING = '2027-02-20T10:00:00Z';

describe('a center that declares its entries done', () => {
  it('cannot weigh any more, while the others still can', async () => {
    const { weighings, record, command, complete, completion } = await setup(DURING);
    await record.execute(command);

    await complete.execute(completion);

    await expect(record.execute(command)).rejects.toMatchObject({
      code: 'center-entry-completed',
    });
    await record.execute({ ...command, centerId: 'center-2', storeId: 'store-3' });
    expect(weighings.all()).toHaveLength(2);
  });

  it('needs no reason when it has weighed', async () => {
    const { progresses, record, command, complete, completion } = await setup(DURING);
    await record.execute(command);

    await complete.execute(completion);

    expect((await progresses.find('drive-2027', 'center-1'))?.toSnapshot().history).toEqual([
      { type: 'completed', by: 'center-1-account', at: '2027-02-20T10:00:00.000Z' },
    ]);
  });

  it('gives a reason when it has weighed nothing', async () => {
    const { progresses, complete, completion } = await setup(DURING);

    await expect(complete.execute(completion)).rejects.toMatchObject({ code: 'reason-required' });
    expect(await progresses.find('drive-2027', 'center-1')).toBeUndefined();

    await complete.execute({ ...completion, reason: 'No volunteer this year' });
    expect((await progresses.find('drive-2027', 'center-1'))?.toSnapshot().history).toEqual([
      expect.objectContaining({ type: 'completed', reason: 'No volunteer this year' }),
    ]);
  });

  it('cannot do it twice', async () => {
    const { complete, completion } = await setup(DURING);
    await complete.execute({ ...completion, reason: 'Nothing to weigh' });

    await expect(
      complete.execute({ ...completion, reason: 'Again' }),
    ).rejects.toMatchObject({ code: 'center-already-completed' });
  });

  it.each(['preparation', 'finished'] as const)(
    'cannot do it unless the food drive runs: %s',
    async (status) => {
      const { progresses, complete, completion } = await setup(DURING, status);

      await expect(
        complete.execute({ ...completion, reason: 'Not the time' }),
      ).rejects.toMatchObject({ code: 'food-drive-not-running' });
      expect(await progresses.find('drive-2027', 'center-1')).toBeUndefined();
    },
  );

  it('must take part in the food drive', async () => {
    const { progresses, complete, completion } = await setup(DURING);

    await expect(
      complete.execute({ ...completion, centerId: 'center-3', reason: 'No store' }),
    ).rejects.toMatchObject({ code: 'center-not-participating' });
    expect(await progresses.find('drive-2027', 'center-3')).toBeUndefined();
  });

  it('does not take part when its only store declined', async () => {
    const { participations, complete, completion } = await setup(DURING);
    const store = await participations.find('drive-2027', 'store-3');
    store?.answer(false, Signature.create('manager-2', new Date('2027-01-13T10:00:00Z')));
    await participations.save(store as StoreParticipation);

    await expect(
      complete.execute({ ...completion, centerId: 'center-2', reason: 'Store declined' }),
    ).rejects.toMatchObject({ code: 'center-not-participating' });
  });

  it('must exist', async () => {
    const { complete, completion } = await setup(DURING);

    await expect(
      complete.execute({ ...completion, centerId: 'center-9', reason: 'Unknown' }),
    ).rejects.toMatchObject({ code: 'center-not-found' });
  });
});

describe('a reopened center', () => {
  it('can weigh again, and the reason is kept', async () => {
    const { weighings, progresses, record, command, completed, reopen, reopening } =
      await setup(DURING);
    await completed();

    await reopen.execute(reopening);
    await record.execute(command);

    expect(weighings.all()).toHaveLength(1);
    expect((await progresses.find('drive-2027', 'center-1'))?.toSnapshot().history.at(-1)).toEqual({
      type: 'reopened',
      reason: 'A forgotten pallet',
      by: 'admin-1',
      at: '2027-02-20T10:00:00.000Z',
    });
  });

  /** center-1 declared its entries done on the last day. */
  const doneOnTheLastDay = () => {
    const progress = CenterProgress.open('drive-2027', 'center-1');
    progress.complete(
      { hasWeighed: true, reason: undefined },
      Signature.create('center-1-account', new Date('2027-03-15T18:00:00Z')),
    );
    return progress;
  };

  it('can enter a late weighing after the last day, while the food drive runs', async () => {
    const { weighings, progresses, record, command, reopen, reopening } =
      await setup('2027-03-17T10:00:00Z');
    await progresses.save(doneOnTheLastDay());

    await reopen.execute(reopening);
    await record.execute(command);

    expect(weighings.all()).toHaveLength(1);
  });

  it('cannot be reopened once the food drive is finished', async () => {
    const { progresses, reopen, reopening } = await setup('2027-03-17T10:00:00Z', 'finished');
    await progresses.save(doneOnTheLastDay());

    await expect(reopen.execute(reopening)).rejects.toMatchObject({
      code: 'food-drive-not-running',
    });
    expect((await progresses.find('drive-2027', 'center-1'))?.isCompleted).toBe(true);
  });

  it('cannot weigh once the food drive is finished, even if reopened before', async () => {
    const { weighings, progresses, record, command } = await setup(
      '2027-03-17T10:00:00Z',
      'finished',
    );
    const progress = doneOnTheLastDay();
    progress.reopen(
      { entriesClosed: true },
      Reason.create('A forgotten pallet'),
      Signature.create('admin-1', new Date('2027-03-16T09:00:00Z')),
    );
    await progresses.save(progress);

    await expect(record.execute(command)).rejects.toMatchObject({
      code: 'food-drive-not-running',
    });
    expect(weighings.all()).toEqual([]);
  });

  it('can declare its entries done again', async () => {
    const { record, command, complete, completion, completed, reopen, reopening } =
      await setup(DURING);
    await completed();
    await reopen.execute(reopening);
    await record.execute(command);

    await complete.execute(completion);

    await expect(record.execute(command)).rejects.toMatchObject({
      code: 'center-entry-completed',
    });
  });

  it('does not need to be done first when the last day is over', async () => {
    const { weighings, progresses, record, command, reopen, reopening } =
      await setup('2027-03-17T10:00:00Z');

    await reopen.execute(reopening);
    await record.execute(command);

    expect(weighings.all()).toHaveLength(1);
    expect((await progresses.find('drive-2027', 'center-1'))?.toSnapshot().history).toEqual([
      {
        type: 'reopened',
        reason: 'A forgotten pallet',
        by: 'admin-1',
        at: '2027-03-17T10:00:00.000Z',
      },
    ]);
  });

  it('is refused while the center can still weigh', async () => {
    const { progresses, reopen, reopening } = await setup(DURING);

    await expect(reopen.execute(reopening)).rejects.toMatchObject({ code: 'center-entry-open' });
    expect(await progresses.find('drive-2027', 'center-1')).toBeUndefined();
  });

  it('is not reopened twice', async () => {
    const { progresses, reopen, reopening } = await setup('2027-03-17T10:00:00Z');
    await reopen.execute(reopening);

    await expect(reopen.execute(reopening)).rejects.toMatchObject({ code: 'center-entry-open' });
    expect(
      (await progresses.find('drive-2027', 'center-1'))?.toSnapshot().history,
    ).toHaveLength(1);
  });

  it('must take part in the food drive', async () => {
    const { progresses, reopen, reopening } = await setup('2027-03-17T10:00:00Z');

    await expect(reopen.execute({ ...reopening, centerId: 'center-3' })).rejects.toMatchObject({
      code: 'center-not-participating',
    });
    expect(await progresses.find('drive-2027', 'center-3')).toBeUndefined();
  });

  it('needs a reason', async () => {
    const { completed, reopen, reopening } = await setup(DURING);
    await completed();

    await expect(reopen.execute({ ...reopening, reason: ' ' })).rejects.toMatchObject({
      code: 'reason-required',
    });
  });

  it('cannot exist before the start', async () => {
    const { reopen, reopening } = await setup(DURING, 'preparation');

    await expect(reopen.execute(reopening)).rejects.toMatchObject({
      code: 'food-drive-not-running',
    });
  });
});

describe('a center whose end the administrator forces', () => {
  it('cannot weigh any more, and the administrator is recorded', async () => {
    const { progresses, record, command, force, forcing } = await setup(DURING);

    await force.execute(forcing);

    await expect(record.execute(command)).rejects.toMatchObject({
      code: 'center-entry-completed',
    });
    expect((await progresses.find('drive-2027', 'center-1'))?.toSnapshot().history).toEqual([
      { type: 'completion-forced', by: 'admin-1', at: '2027-02-20T10:00:00.000Z' },
    ]);
  });

  it('can be reopened, even if it never declared anything before the last day', async () => {
    const { weighings, record, command, force, forcing, reopen, reopening } =
      await setup('2027-03-17T10:00:00Z');

    await force.execute(forcing);
    await reopen.execute(reopening);
    await record.execute(command);

    expect(weighings.all()).toHaveLength(1);
  });

  it('must not be done already', async () => {
    const { completed, force, forcing } = await setup(DURING);
    await completed();

    await expect(force.execute(forcing)).rejects.toMatchObject({
      code: 'center-already-completed',
    });
  });

  it('cannot be forced before the start', async () => {
    const { force, forcing } = await setup(DURING, 'preparation');

    await expect(force.execute(forcing)).rejects.toMatchObject({ code: 'food-drive-not-running' });
  });

  it('must take part in the food drive', async () => {
    const { progresses, force, forcing } = await setup(DURING);

    await expect(force.execute({ ...forcing, centerId: 'center-3' })).rejects.toMatchObject({
      code: 'center-not-participating',
    });
    expect(await progresses.find('drive-2027', 'center-3')).toBeUndefined();
  });

  it('cannot be forced once the food drive is finished', async () => {
    const { progresses, force, forcing } = await setup(DURING, 'finished');

    await expect(force.execute(forcing)).rejects.toMatchObject({ code: 'food-drive-not-running' });
    expect(await progresses.find('drive-2027', 'center-1')).toBeUndefined();
  });

  it('must exist', async () => {
    const { force, forcing } = await setup(DURING);

    await expect(force.execute({ ...forcing, centerId: 'center-9' })).rejects.toMatchObject({
      code: 'center-not-found',
    });
  });
});
