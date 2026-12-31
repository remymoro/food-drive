import { CenterProgress, Signature, StoreParticipation } from '@food-drive/food-drive-domain';
import { describe, expect, it } from 'vitest';
import { CompleteCenter, ForceCenterCompletion, RecordWeighing, ReopenCenter } from './index.js';
import { SequentialIds, surveySetup } from './testing/index.js';

/** A running food drive whose last day is 15 March 2027, with one participating store. */
async function setup(now: string, status: 'preparation' | 'running' | 'finished' = 'running') {
  const { foodDrives, participations, directory, weighings, progresses, clock } = await surveySetup(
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
  const record = new RecordWeighing(
    foodDrives,
    participations,
    weighings,
    progresses,
    directory,
    new SequentialIds('weighing'),
    clock,
  );
  const command = {
    foodDriveId: 'drive-2027',
    centerId: 'center-1',
    storeId: 'store-1',
    lines: [{ productFamilyId: 'canned', kilograms: 12.5 }],
    recordedBy: 'center-1-account',
  };
  const complete = new CompleteCenter(foodDrives, progresses, weighings, directory, clock);
  const completion = {
    foodDriveId: 'drive-2027',
    centerId: 'center-1',
    completedBy: 'center-1-account',
  };
  const reopen = new ReopenCenter(foodDrives, progresses, clock);
  const reopening = {
    foodDriveId: 'drive-2027',
    centerId: 'center-1',
    reason: 'A forgotten pallet',
    reopenedBy: 'admin-1',
  };
  /** center-1 declared its entries done. */
  const completed = () => complete.execute({ ...completion, reason: 'Nothing left' });
  const force = new ForceCenterCompletion(foodDrives, progresses, directory, clock);
  const forcing = { foodDriveId: 'drive-2027', centerId: 'center-1', forcedBy: 'admin-1' };
  return {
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

  it('cannot do it before the start', async () => {
    const { complete, completion } = await setup(DURING, 'preparation');

    await expect(
      complete.execute({ ...completion, reason: 'Too early' }),
    ).rejects.toMatchObject({ code: 'food-drive-not-started' });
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

  it.each(['running', 'finished'] as const)(
    'can enter a late weighing after the last day, food drive %s',
    async (status) => {
      const context = await setup('2027-03-17T10:00:00Z', status);
      const { weighings, progresses, record, command, reopen, reopening } = context;
      const progress = CenterProgress.open('drive-2027', 'center-1');
      progress.complete(
        { hasWeighed: true, reason: undefined },
        Signature.create('center-1-account', new Date('2027-03-15T18:00:00Z')),
      );
      await progresses.save(progress);

      await reopen.execute(reopening);
      await record.execute(command);

      expect(weighings.all()).toHaveLength(1);
    },
  );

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

  it('must have been done first', async () => {
    const { progresses, reopen, reopening } = await setup(DURING);

    await expect(reopen.execute(reopening)).rejects.toMatchObject({ code: 'center-not-completed' });
    expect(await progresses.find('drive-2027', 'center-1')).toBeUndefined();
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
      code: 'food-drive-not-started',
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

    await expect(force.execute(forcing)).rejects.toMatchObject({ code: 'food-drive-not-started' });
  });

  it('must exist', async () => {
    const { force, forcing } = await setup(DURING);

    await expect(force.execute({ ...forcing, centerId: 'center-9' })).rejects.toMatchObject({
      code: 'center-not-found',
    });
  });
});
