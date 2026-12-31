import { beforeEach, describe, expect, it } from 'vitest';
import { atOnce, useTwoServers } from './testing/two-servers.js';

const { test, servers, together } = useTwoServers('2027-02-06T10:00:00Z');
const foodDriveId = 'drive-2027';
const admin = 'admin-1';

/** market and corner, of north, and plaza, of south, participate. */
beforeEach(async () => {
  await test.current.query("UPDATE food_drive.food_drive SET status = 'preparation'");
  for (const [centerId, storeId] of [
    ['north', 'market'],
    ['north', 'corner'],
    ['south', 'plaza'],
  ] as const) {
    await servers.here.declare.execute({
      foodDriveId,
      centerId,
      storeId,
      participates: true,
      declaredBy: centerId,
    });
  }
  await test.current.query("UPDATE food_drive.food_drive SET status = 'running'");
});

const weigh = (storeId = 'market', centerId = 'north') =>
  servers.here.record.execute({
    weighingId: `weighing-${storeId}`,
    foodDriveId,
    centerId,
    storeId,
    lines: [{ productFamilyId: 'rice', kilograms: 5 }],
    recordedBy: centerId,
  });
const remove = (storeId = 'market', server: 'here' | 'there' = 'there') =>
  servers[server].remove.execute({ foodDriveId, storeId, reason: 'Closed', removedBy: admin });
const weighed = (storeId = 'market') =>
  servers.here.weighings.countActiveForStore(foodDriveId, storeId);
const statusOf = async (storeId: string) =>
  (await servers.here.stores.find(foodDriveId, storeId))?.status;

describe('the removal of a store', () => {
  it('comes before a weighing, which is then refused', async () => {
    expect(await together(remove, weigh)).toEqual(['done', 'store-not-participating']);

    expect(await weighed()).toBe(0);
  });

  it('is refused when a weighing has just come in', async () => {
    expect(await together(weigh, remove)).toEqual(['done', 'store-with-weighing']);

    expect(await statusOf('market')).toBe('participates');
  });

  it('never takes out the last participating store', async () => {
    await remove('corner');

    const outcomes = await atOnce(() => remove('market', 'here'), () => remove('plaza', 'there'));

    expect(outcomes).toEqual(['done', 'food-drive-without-store']);
    const left = [await statusOf('market'), await statusOf('plaza')];
    expect(left.filter((status) => status === 'participates')).toHaveLength(1);
  });
});
