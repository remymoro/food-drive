import type { StoreParticipationRepository } from '@food-drive/food-drive-application';
import { InMemoryStoreParticipationRepository } from '@food-drive/food-drive-application/testing';
import {
  StoreParticipation,
  type StoreParticipationSnapshot,
} from '@food-drive/food-drive-domain';
import { beforeEach, describe, expect, it } from 'vitest';
import { PrismaStoreParticipationRepository } from './index.js';
import { useFoodDriveDatabase } from './testing/food-drive-database.js';

const test = useFoodDriveDatabase();

const silent: StoreParticipationSnapshot = {
  foodDriveId: 'drive-2027',
  storeId: 'store-1',
  managingCenterId: 'center-1',
  history: [],
};
const by = 'admin-1';
const answered = {
  type: 'answered',
  participates: true,
  by: 'manager-1',
  at: '2027-01-12T10:00:00.123Z',
} as const;

describe.each([
  ['in memory', () => new InMemoryStoreParticipationRepository()],
  ['in PostgreSQL', () => new PrismaStoreParticipationRepository(test.current.database)],
])('the participations of stores %s', (_, open) => {
  let participations: StoreParticipationRepository;
  const save = (snapshot: StoreParticipationSnapshot) =>
    participations.save(StoreParticipation.restore(snapshot));
  const reload = async (foodDriveId = 'drive-2027', storeId = 'store-1') =>
    (await participations.find(foodDriveId, storeId))?.toSnapshot();
  beforeEach(() => {
    participations = open();
  });

  it('keeps a store that has not answered', async () => {
    await save(silent);

    expect(await reload()).toEqual(silent);
  });

  it('gives back every kind of event, in order', async () => {
    const snapshot: StoreParticipationSnapshot = {
      ...silent,
      managingCenterId: 'center-2',
      history: [
        answered,
        { type: 'answered', participates: false, by, at: '2027-01-13T10:00:00.000Z' },
        {
          type: 'corrected',
          participates: true,
          reason: 'It changed its mind',
          by,
          at: '2027-01-14T10:00:00.000Z',
        },
        {
          type: 'reassigned',
          fromCenterId: 'center-1',
          toCenterId: 'center-2',
          by,
          at: '2027-01-15T10:00:00.000Z',
        },
        { type: 'removed', reason: 'Closed for works', by, at: '2027-02-08T10:00:00.000Z' },
        { type: 'added', reason: 'The works are over', by, at: '2027-02-09T10:00:00.000Z' },
      ],
    };

    await save(snapshot);

    expect(await reload()).toEqual(snapshot);
  });

  it('adds to the history of a participation saved again', async () => {
    await save({ ...silent, history: [answered] });
    const participation = await participations.find('drive-2027', 'store-1');
    const next = {
      type: 'reassigned',
      fromCenterId: 'center-1',
      toCenterId: 'center-2',
      by,
      at: '2027-01-15T10:00:00.000Z',
    } as const;

    await save({
      ...(participation as StoreParticipation).toSnapshot(),
      managingCenterId: 'center-2',
      history: [answered, next],
    });

    expect(await reload()).toEqual({
      ...silent,
      managingCenterId: 'center-2',
      history: [answered, next],
    });
  });

  it('keeps the stores and the food drives apart', async () => {
    await save({ ...silent, history: [answered] });
    await save({ ...silent, storeId: 'store-2' });
    await save({ ...silent, foodDriveId: 'drive-2028' });

    const found = await participations.findByFoodDrive('drive-2027');

    expect(found.map(({ storeId }) => storeId).sort()).toEqual(['store-1', 'store-2']);
    expect(found.find(({ storeId }) => storeId === 'store-1')?.status).toBe('participates');
    expect(await reload('drive-2028')).toEqual({ ...silent, foodDriveId: 'drive-2028' });
    expect(await reload('drive-2027', 'store-9')).toBeUndefined();
  });
});
