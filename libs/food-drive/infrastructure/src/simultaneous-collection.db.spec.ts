import { beforeEach, describe, expect, it } from 'vitest';
import { atOnce, useTwoServers } from './testing/two-servers.js';

const { test, servers, together } = useTwoServers('2027-02-06T10:00:00Z');
const foodDriveId = 'drive-2027';
const admin = 'admin-1';

/** market and corner, of north, and plaza, of south, participate. shop, of east, is silent. */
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

const complete = (centerId = 'north', reason?: string) =>
  servers.here.complete.execute({
    foodDriveId,
    centerId,
    completedBy: centerId,
    ...(reason && { reason }),
  });
const force = () =>
  servers.there.force.execute({ foodDriveId, centerId: 'north', forcedBy: admin });
const cancel = () =>
  servers.there.cancel.execute({
    weighingId: 'weighing-market',
    reason: 'Wrong store',
    actor: { role: 'administrator' },
    cancelledBy: admin,
  });
const historyOf = async (centerId: string) =>
  (await servers.here.progresses.find(foodDriveId, centerId))?.toSnapshot().history;

describe('the end of a center', () => {
  it('comes before a cancellation, which is then refused', async () => {
    await weigh();

    expect(await together(complete, cancel)).toEqual(['done', 'center-entry-completed']);

    expect(await weighed()).toBe(1);
  });

  it('needs a reason when its only weighing has just been cancelled', async () => {
    await weigh();

    expect(await together(cancel, complete)).toEqual(['done', 'reason-required']);

    expect(await historyOf('north')).toBeUndefined();
  });

  it('comes before a weighing, which is then refused', async () => {
    const early = () => complete('north', 'Nothing collected');

    expect(await together(early, weigh)).toEqual(['done', 'center-entry-completed']);

    expect(await weighed()).toBe(0);
  });

  it('is recorded once, by the center or by the administrator', async () => {
    await weigh();

    expect(await together(complete, force)).toEqual(['done', 'center-already-completed']);

    expect(await historyOf('north')).toMatchObject([{ type: 'completed' }]);
  });

  it('is refused to the center when the administrator has just forced it', async () => {
    await weigh();

    expect(await together(force, complete)).toEqual(['done', 'center-already-completed']);

    expect(await historyOf('north')).toMatchObject([{ type: 'completion-forced' }]);
  });
});

it('cancels a weighing once, and tells the second one', async () => {
  await weigh();

  expect(await together(cancel, cancel)).toEqual(['done', 'weighing-already-cancelled']);
});

describe('the closure', () => {
  const approve = () => servers.here.approve.execute({ foodDriveId, approvedBy: admin });
  const reopen = () =>
    servers.there.reopen.execute({ foodDriveId, reason: 'Forgotten', reopenedBy: admin });
  const reopenCenter = () =>
    servers.there.reopenCenter.execute({
      foodDriveId,
      centerId: 'north',
      reason: 'Forgotten',
      reopenedBy: admin,
    });
  const addStore = () =>
    servers.there.add.execute({ foodDriveId, storeId: 'shop', reason: 'Forgotten', addedBy: admin });
  const drive = async () => (await servers.here.drives.findById(foodDriveId))?.toSnapshot();

  /** Every center is done, so the closure is requested. */
  beforeEach(async () => {
    await complete('north', 'Nothing collected');
    await complete('south', 'Nothing collected');
  });

  it.each([
    ['the reopening of a center', reopenCenter],
    ['a new store', addStore],
  ])('is refused after %s', async (_, action) => {
    expect(await together(action, approve)).toEqual(['done', 'closure-not-requested']);

    expect(await drive()).toMatchObject({ status: 'running' });
  });

  it.each([
    ['the reopening of a center', reopenCenter],
    ['a new store', addStore],
    ['a weighing', weigh],
    ['another approval', approve],
  ])('comes before %s, which is then refused', async (_, action) => {
    expect(await together(approve, action)).toEqual(['done', 'food-drive-not-running']);

    expect(await drive()).toMatchObject({
      status: 'finished',
      closureHistory: [{ type: 'closed' }],
    });
    expect(await historyOf('north')).toHaveLength(1);
    expect(await statusOf('shop')).toBeUndefined();
    expect(await weighed()).toBe(0);
  });

  it('is reopened once', async () => {
    await approve();

    expect(await together(reopen, reopen)).toEqual(['done', 'food-drive-not-finished']);

    expect((await drive())?.closureHistory).toHaveLength(2);
  });
});
