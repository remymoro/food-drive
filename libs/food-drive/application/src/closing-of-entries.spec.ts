import { Signature, StoreParticipation } from '@food-drive/food-drive-domain';
import { describe, expect, it } from 'vitest';
import { RecordWeighing } from './index.js';
import { SequentialIds, surveySetup } from './testing/index.js';

/** A running food drive whose last day is 15 March 2027, with one participating store. */
async function setup(now: string) {
  const { foodDrives, participations, directory, weighings, clock } = await surveySetup({
    status: 'running',
    now,
  });
  const store = StoreParticipation.open({
    foodDriveId: 'drive-2027',
    storeId: 'store-1',
    managingCenterId: 'center-1',
  });
  store.answer(true, Signature.create('manager-1', new Date('2027-01-12T10:00:00Z')));
  await participations.save(store);
  const record = new RecordWeighing(
    foodDrives,
    participations,
    weighings,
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
