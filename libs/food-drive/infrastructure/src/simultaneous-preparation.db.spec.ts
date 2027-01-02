import { FixedClock } from '@food-drive/shared-application/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { serverOn, useTwoServers } from './testing/two-servers.js';

const now = '2027-02-05T08:00:00Z';
const { test, servers, together } = useTwoServers(now);
const foodDriveId = 'drive-2027';

beforeEach(async () => {
  await test.current.query(`
    UPDATE food_drive.food_drive SET status = 'preparation';
    TRUNCATE food_drive.food_drive_catalog CASCADE`);
});

const answer = (participates = true, storeId = 'market') =>
  servers.here.declare.execute({
    foodDriveId,
    centerId: 'north',
    storeId,
    participates,
    declaredBy: 'north',
  });
const correct = (participates = false) =>
  servers.there.correct.execute({
    foodDriveId,
    storeId: 'market',
    participates,
    reason: 'Closed for works',
    correctedBy: 'admin-1',
  });
const reassign = () =>
  servers.there.reassign.execute({
    foodDriveId,
    storeId: 'market',
    toCenterId: 'south',
    reassignedBy: 'admin-1',
  });
const start = () => servers.here.start.execute(foodDriveId);
const status = async () => (await servers.here.drives.findById(foodDriveId))?.status;
const toldCenters = async () => {
  const rows = await test.current.query<{ center_id: string }>(
    'SELECT center_id FROM food_drive.notification ORDER BY center_id',
  );
  return rows.map(({ center_id }) => center_id);
};
const catalogOf = async (server: 'here' | 'there' = 'here') =>
  (await servers[server].catalogs.find(foodDriveId))?.toSnapshot();
const market = async () => (await servers.here.stores.find(foodDriveId, 'market'))?.toSnapshot();

describe('two answers for the same store', () => {
  it('are both kept in the history', async () => {
    expect(await together(() => answer(true), () => correct(false))).toEqual(['done', 'done']);

    expect((await market())?.history).toMatchObject([
      { type: 'answered', participates: true },
      { type: 'corrected', participates: false },
    ]);
  });

  it('keep the answer of a store that moves to another center', async () => {
    expect(await together(answer, reassign)).toEqual(['done', 'done']);

    expect(await market()).toMatchObject({
      managingCenterId: 'south',
      history: [{ type: 'answered' }, { type: 'reassigned' }],
    });
  });

  it('do not let a center answer for a store that has just left it', async () => {
    expect(await together(reassign, answer)).toEqual(['done', 'store-managed-by-another-center']);

    expect(await market()).toMatchObject({
      managingCenterId: 'south',
      history: [{ type: 'reassigned' }],
    });
  });
});

it('validates a list once, and tells the second one', async () => {
  const validate = (server: 'here' | 'there') =>
    servers[server].validate.execute({ foodDriveId, centerId: 'north', validatedBy: server });

  await answer();
  await answer(false, 'corner');

  expect(await together(() => validate('here'), () => validate('there'))).toEqual([
    'done',
    'store-list-already-validated',
  ]);

  const validations = await servers.here.lists.findByFoodDrive(foodDriveId);
  expect(validations.map(({ signature }) => signature.by)).toEqual(['here']);
});

it('reminds a center once, when two administrators ask together', async () => {
  const remind = (server: 'here' | 'there') =>
    servers[server].remind.execute({ foodDriveId, centerId: 'north' });

  expect(await together(() => remind('here'), () => remind('there'))).toEqual([
    'done',
    'reminder-not-read',
  ]);

  expect(await toldCenters()).toEqual(['north']);
});

it('does not let an answer slip in behind a validation', async () => {
  await answer();
  await answer(false, 'corner');
  const validate = () =>
    servers.there.validate.execute({ foodDriveId, centerId: 'north', validatedBy: 'there' });

  expect(await together(validate, () => answer(false))).toEqual(['done', 'store-list-closed']);

  expect((await market())?.history).toHaveLength(1);
});

describe('the start', () => {
  beforeEach(() => answer(true));

  it('is refused when the last participating store has just been corrected', async () => {
    expect(await together(correct, start)).toEqual(['done', 'food-drive-without-store']);

    expect(await status()).toBe('preparation');
  });

  it('comes before a correction, which is then refused', async () => {
    expect(await together(start, correct)).toEqual(['done', 'food-drive-not-in-preparation']);

    expect(await status()).toBe('running');
    expect((await market())?.history).toHaveLength(1);
  });

  it('is not undone by a change of the name', async () => {
    const edit = () =>
      servers.there.edit.execute({
        foodDriveId,
        name: 'Renamed',
        startDay: '2027-02-05',
        endDay: '2027-03-15',
      });

    expect(await together(start, edit)).toEqual(['done', 'food-drive-not-in-preparation']);

    expect(await status()).toBe('running');
  });

  it('happens once, and tells each center once', async () => {
    const again = () => servers.there.start.execute(foodDriveId);

    expect(await together(start, again)).toEqual(['done', 'food-drive-not-in-preparation']);

    expect(await toldCenters()).toEqual(['east', 'north', 'south']);
    const catalog = await catalogOf('there');
    expect(catalog?.products.map(({ id }) => id)).toEqual(['rice']);
  });

  it('is undone when a center cannot be told, then tells every center once', async () => {
    const broken = serverOn(test.current.database, new FixedClock(now));
    broken.events.subscribe('food-drive-started', {
      handle: () => Promise.reject(new Error('Power cut')),
    });

    await expect(broken.start.execute(foodDriveId)).rejects.toThrow('Power cut');
    expect(await status()).toBe('preparation');
    expect(await toldCenters()).toEqual([]);
    expect(await catalogOf()).toBeUndefined();

    await start();
    expect(await status()).toBe('running');
    expect(await toldCenters()).toEqual(['east', 'north', 'south']);
    expect(await catalogOf()).toBeDefined();
  });

  it('is undone when its products cannot be kept', async () => {
    const broken = serverOn(test.current.database, new FixedClock(now), {
      add: () => Promise.reject(new Error('Power cut')),
      find: async () => undefined,
    });

    await expect(broken.start.execute(foodDriveId)).rejects.toThrow('Power cut');

    expect(await status()).toBe('preparation');
    expect(await toldCenters()).toEqual([]);
  });
});
