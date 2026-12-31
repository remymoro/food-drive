import { Signature, StoreParticipation } from '@food-drive/food-drive-domain';
import { describe, expect, it } from 'vitest';
import { RecordWeighing } from './index.js';
import { SequentialIds, surveySetup } from './testing/index.js';

async function setup(status: 'preparation' | 'running' | 'finished' = 'running') {
  const { foodDrives, participations, directory, weighings, progresses, clock } = await surveySetup({
    status,
    now: '2027-02-06T10:00:00Z',
  });
  const signature = Signature.create('manager-1', new Date('2027-01-12T10:00:00Z'));
  // store-1 and store-2 participate; store-3, of center-2, declines;
  // store-4 has not answered.
  for (const [storeId, managingCenterId, participates] of [
    ['store-1', 'center-1', true],
    ['store-2', 'center-1', true],
    ['store-3', 'center-2', false],
    ['store-4', 'center-1', null],
  ] as const) {
    const store = StoreParticipation.open({
      foodDriveId: 'drive-2027',
      storeId,
      managingCenterId,
    });
    if (participates !== null) {
      store.answer(participates, signature);
    }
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
  return { weighings, record, command };
}

describe('RecordWeighing', () => {
  it('records a weighing with its lines, its center and its date', async () => {
    const { weighings, record, command } = await setup();

    await record.execute(command);

    expect(weighings.all()).toEqual([
      {
        id: 'weighing-1',
        foodDriveId: 'drive-2027',
        storeId: 'store-1',
        centerId: 'center-1',
        number: 1,
        lines: [{ productFamilyId: 'canned', kilograms: 12.5 }],
        recordedBy: 'center-1-account',
        recordedAt: '2027-02-06T10:00:00.000Z',
      },
    ]);
  });

  it('numbers the weighings of each store from 1', async () => {
    const { record, command } = await setup();

    expect(await record.execute(command)).toEqual({ id: 'weighing-1', number: 1 });
    expect(await record.execute(command)).toEqual({ id: 'weighing-2', number: 2 });
    expect(await record.execute({ ...command, storeId: 'store-2' })).toEqual({
      id: 'weighing-3',
      number: 1,
    });
  });

  it.each(['preparation', 'finished'] as const)('refuses a food drive in %s', async (status) => {
    const { weighings, record, command } = await setup(status);

    await expect(record.execute(command)).rejects.toMatchObject({
      code: 'food-drive-not-running',
    });
    expect(weighings.all()).toEqual([]);
  });

  it('refuses an unknown product family', async () => {
    const { weighings, record, command } = await setup();
    const lines = [{ productFamilyId: 'unknown', kilograms: 1 }];

    await expect(record.execute({ ...command, lines })).rejects.toMatchObject({
      code: 'product-family-not-found',
    });
    expect(weighings.all()).toEqual([]);
  });

  it.each([
    ['a store that declines', 'center-2', 'store-3'],
    ['a silent store', 'center-1', 'store-4'],
    ['a store unknown to the food drive', 'center-1', 'store-9'],
  ])('refuses %s: nothing is recorded', async (_, centerId, storeId) => {
    const { weighings, record, command } = await setup();

    await expect(record.execute({ ...command, centerId, storeId })).rejects.toMatchObject({
      code: 'store-not-participating',
    });
    expect(weighings.all()).toEqual([]);
  });

  it('refuses the store of another center', async () => {
    const { weighings, record, command } = await setup();

    await expect(record.execute({ ...command, centerId: 'center-2' })).rejects.toMatchObject({
      code: 'store-managed-by-another-center',
    });
    expect(weighings.all()).toEqual([]);
  });
});
