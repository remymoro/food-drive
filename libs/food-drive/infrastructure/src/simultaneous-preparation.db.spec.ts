import { beforeEach, describe, expect, it } from 'vitest';
import { useTwoServers } from './testing/two-servers.js';

const { test, servers, together } = useTwoServers('2027-02-05T08:00:00Z');
const foodDriveId = 'drive-2027';

beforeEach(async () => {
  await test.current.query("UPDATE food_drive.food_drive SET status = 'preparation'");
});

const answer = (participates = true) =>
  servers.here.declare.execute({
    foodDriveId,
    centerId: 'north',
    storeId: 'market',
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

  expect(await together(() => validate('here'), () => validate('there'))).toEqual([
    'done',
    'store-list-already-validated',
  ]);

  const validations = await servers.here.lists.findByFoodDrive(foodDriveId);
  expect(validations.map(({ signature }) => signature.by)).toEqual(['here']);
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

    const told = await test.current.query('SELECT center_id FROM food_drive.notification');
    expect(told).toHaveLength(2);
  });
});
