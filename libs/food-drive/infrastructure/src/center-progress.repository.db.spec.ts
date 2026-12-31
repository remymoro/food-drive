import type { CenterProgressRepository } from '@food-drive/food-drive-application';
import { InMemoryCenterProgressRepository } from '@food-drive/food-drive-application/testing';
import { CenterProgress, type CenterProgressSnapshot } from '@food-drive/food-drive-domain';
import { beforeEach, describe, expect, it } from 'vitest';
import { PrismaCenterProgressRepository } from './index.js';
import { useFoodDriveDatabase } from './testing/food-drive-database.js';

const test = useFoodDriveDatabase();

const done = { type: 'completed', by: 'center-1', at: '2027-03-15T18:00:00.123Z' } as const;
const reopened = {
  type: 'reopened',
  reason: 'A forgotten pallet',
  by: 'admin-1',
  at: '2027-03-16T10:00:00.000Z',
} as const;

describe.each([
  ['in memory', () => new InMemoryCenterProgressRepository()],
  ['in PostgreSQL', () => new PrismaCenterProgressRepository(test.current.database)],
])('the progress of centers %s', (_, open) => {
  let progresses: CenterProgressRepository;
  const save = (history: CenterProgressSnapshot['history'], centerId = 'center-1') =>
    progresses.save(CenterProgress.restore({ foodDriveId: 'drive-2027', centerId, history }));
  const history = async (centerId = 'center-1', foodDriveId = 'drive-2027') =>
    (await progresses.find(foodDriveId, centerId))?.toSnapshot().history;
  beforeEach(() => {
    progresses = open();
  });

  it('gives back every kind of event, in order', async () => {
    const events = [
      { ...done, reason: 'Nothing was collected' },
      reopened,
      { type: 'completion-forced', by: 'admin-1', at: '2027-03-17T10:00:00.000Z' },
      { ...reopened, at: '2027-03-18T10:00:00.000Z' },
      { ...done, at: '2027-03-18T12:00:00.000Z' },
    ] as const;

    await save(events);

    expect(await history()).toEqual(events);
  });

  it('adds to the history of a progress saved again', async () => {
    await save([done]);
    await save([done, reopened]);

    expect(await history()).toEqual([done, reopened]);
    expect((await progresses.find('drive-2027', 'center-1'))?.isReopened).toBe(true);
  });

  it('keeps the centers and the food drives apart', async () => {
    await save([done]);
    await save([done, reopened], 'center-2');

    expect(await history('center-1')).toEqual([done]);
    expect(await history('center-3')).toBeUndefined();
    expect(await history('center-1', 'drive-2028')).toBeUndefined();
  });
});
