import { Signature, StoreParticipation } from '@food-drive/food-drive-domain';
import { describe, expect, it } from 'vitest';
import { CompleteCenter, RecordWeighing } from './index.js';
import { SequentialIds, surveySetup } from './testing/index.js';

/** A running food drive whose last day is 15 March 2027, with one participating store. */
async function setup(now: string, status: 'preparation' | 'running' = 'running') {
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
  const complete = new CompleteCenter(
    foodDrives,
    participations,
    progresses,
    weighings,
    directory,
    clock,
  );
  const completion = {
    foodDriveId: 'drive-2027',
    centerId: 'center-1',
    completedBy: 'center-1-account',
  };
  return { participations, weighings, progresses, record, command, complete, completion };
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
    ).rejects.toMatchObject({ code: 'food-drive-not-running' });
  });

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
