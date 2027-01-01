import type { WeighingSnapshot } from '@food-drive/food-drive-domain';
import type { Adapters, wireApplication } from '../wire-application.js';

const ADMIN = 'admin-1';

/** What the story needs from the test tool. The test gives it: the core imports none. */
type Expect = (actual: unknown) => {
  toEqual(expected: unknown): void;
  rejects: { toMatchObject(expected: object): Promise<unknown> };
};

/** Where the story is played: in memory, or on a real database. */
export interface Stage {
  /** Starts the application, or starts it again: only what was saved is left. */
  open(instant: string): Promise<Adapters & ReturnType<typeof wireApplication>>;
  /** Time passes, without a restart. */
  at(instant: string): void;
  notifiedCenters(): Promise<string[]>;
  /** The directory moves on: the beans receive the code B2 and the family vegetables. */
  changeBeans(): Promise<void>;
  expect: Expect;
}

/**
 * Plays a whole food drive, from its creation to a corrected closure. The application
 * restarts three times on the way. The centers are north (market and corner), south
 * (plaza) and east (shop).
 */
export async function playWholeFoodDrive(stage: Stage): Promise<void> {
  const { expect } = stage;
  let app = await stage.open('2027-01-10T09:00:00Z');
  const restartAt = async (instant: string) => {
    app = await stage.open(instant);
  };

  // January: the administrator creates the food drive, the centers answer.
  const foodDriveId = await app.create.execute({
    name: 'Collecte 2027',
    startDay: '2027-02-05',
    endDay: '2027-03-15',
  });
  const drive = async () => (await app.drives.findById(foodDriveId))?.toSnapshot();
  const answer = (centerId: string, storeId: string, participates: boolean) =>
    app.declare.execute({ foodDriveId, centerId, storeId, participates, declaredBy: centerId });
  const weigh = (centerId: string, storeId: string, weighingId: string, kilograms: number) =>
    app.record.execute({
      weighingId,
      foodDriveId,
      centerId,
      storeId,
      lines: [{ productId: 'beans', kilograms }],
      recordedBy: centerId,
    });
  /** Everything that was recorded: w-6 and w-8 are refused below. */
  const weighings = async () => {
    const ids = [1, 2, 3, 4, 5, 6, 7, 8].map((number) => `w-${number}`);
    const found = await Promise.all(ids.map((id) => app.weighings.findById(id)));
    return found.flatMap((weighing) => (weighing ? [weighing.toSnapshot()] : []));
  };
  const done = (centerId: string) =>
    app.complete.execute({ foodDriveId, centerId, completedBy: centerId });

  await answer('north', 'market', true);
  await answer('north', 'corner', false);
  await answer('south', 'plaza', true);
  await app.validate.execute({ foodDriveId, centerId: 'north', validatedBy: 'north' });
  await app.validate.execute({ foodDriveId, centerId: 'south', validatedBy: 'south' });
  expect(await app.pending.execute(foodDriveId)).toEqual(['east']);
  await app.correct.execute({
    foodDriveId,
    storeId: 'corner',
    participates: true,
    reason: 'The store changed its mind',
    correctedBy: ADMIN,
  });

  // 5 February: the silence of east does not prevent the start.
  stage.at('2027-02-05T08:00:00Z');
  await app.start.execute(foodDriveId);
  expect((await drive())?.status).toEqual('running');
  expect((await stage.notifiedCenters()).sort()).toEqual([
    'east',
    'north',
    'south',
  ]);

  // February: weighings, one sent twice, one entered by mistake.
  await restartAt('2027-02-06T10:00:00Z');
  const first = await weigh('north', 'market', 'w-1', 12.5);
  expect(await weigh('north', 'market', 'w-1', 12.5)).toEqual(first);
  await weigh('north', 'market', 'w-2', 300);
  await app.cancel.execute({
    weighingId: 'w-2',
    reason: 'One zero too many',
    actor: { role: 'center', centerId: 'north' },
    cancelledBy: 'north',
  });
  expect(await weigh('north', 'market', 'w-3', 30)).toEqual({ id: 'w-3', number: 3 });
  await weigh('south', 'plaza', 'w-4', 20);

  // The forgotten shop comes in, the closed corner goes out.
  await expect(weigh('east', 'shop', 'w-5', 5)).rejects.toMatchObject({
    code: 'store-not-participating',
  });
  await app.add.execute({ foodDriveId, storeId: 'shop', reason: 'Forgotten', addedBy: ADMIN });
  await weigh('east', 'shop', 'w-5', 5);
  await app.remove.execute({
    foodDriveId,
    storeId: 'corner',
    reason: 'Closed for works',
    removedBy: ADMIN,
  });

  // 15 March: north and south are done. East forgets, and midnight passes.
  stage.at('2027-03-15T20:00:00Z');
  await done('north');
  await done('south');
  expect((await drive())?.closureRequested).toEqual(undefined);
  await restartAt('2027-03-16T09:00:00Z');
  await expect(weigh('east', 'shop', 'w-6', 1)).rejects.toMatchObject({
    code: 'food-drive-entry-closed',
  });
  await app.force.execute({ foodDriveId, centerId: 'east', forcedBy: ADMIN });
  expect((await drive())?.closureRequested).toEqual(true);
  await app.approve.execute({ foodDriveId, approvedBy: ADMIN });
  expect((await drive())?.status).toEqual('finished');
  expect(kilogramsByCenter(await weighings())).toEqual({ north: 43, south: 20, east: 5 });

  // 20 March: south finds forgotten parcels. Only south opens again.
  // Meanwhile the directory already prepares 2028: this food drive keeps its own products.
  await stage.changeBeans();
  await restartAt('2027-03-20T10:00:00Z');
  await expect(weigh('south', 'plaza', 'w-7', 4)).rejects.toMatchObject({
    code: 'food-drive-not-running',
  });
  await app.reopen.execute({ foodDriveId, reason: 'Forgotten parcels', reopenedBy: ADMIN });
  await app.reopenCenter.execute({
    foodDriveId,
    centerId: 'south',
    reason: 'Forgotten parcels',
    reopenedBy: ADMIN,
  });
  expect((await drive())?.status).toEqual('correcting');
  await weigh('south', 'plaza', 'w-7', 4);
  await expect(weigh('north', 'market', 'w-8', 1)).rejects.toMatchObject({
    code: 'food-drive-entry-closed',
  });
  await expect(
    app.approve.execute({ foodDriveId, approvedBy: ADMIN }),
  ).rejects.toMatchObject({ code: 'closure-not-requested' });
  await done('south');
  await app.approve.execute({ foodDriveId, approvedBy: ADMIN });

  // The end: the right totals, and nothing was erased on the way.
  const closed = await drive();
  expect(closed?.status).toEqual('finished');
  expect(closed?.closureHistory?.map(({ type, at }) => [type, at.slice(0, 10)])).toEqual([
    ['closed', '2027-03-16'],
    ['reopened', '2027-03-20'],
    ['closed', '2027-03-20'],
  ]);
  expect(kilogramsByCenter(await weighings())).toEqual({ north: 43, south: 24, east: 5 });
  expect((await weighings()).map(({ id }) => id)).toEqual([
    'w-1',
    'w-2',
    'w-3',
    'w-4',
    'w-5',
    'w-7',
  ]);
  for (const { lines } of await weighings()) {
    expect(lines.map(({ productCode, productFamilyId }) => [productCode, productFamilyId])).toEqual([
      ['B1', 'canned'],
    ]);
  }
  const corner = await app.stores.find(foodDriveId, 'corner');
  expect(corner?.toSnapshot().history.map(({ type }) => type)).toEqual([
    'answered',
    'corrected',
    'removed',
  ]);
  const progressOf = async (centerId: string) => {
    const progress = await app.progresses.find(foodDriveId, centerId);
    return progress?.toSnapshot().history.map(({ type }) => type);
  };
  expect(await progressOf('north')).toEqual(['completed']);
  expect(await progressOf('south')).toEqual(['completed', 'reopened', 'completed']);
  expect(await progressOf('east')).toEqual(['completion-forced']);
}

function kilogramsByCenter(weighings: readonly WeighingSnapshot[]): Record<string, number> {
  const totals: Record<string, number> = {};
  for (const { centerId, lines, cancellation } of weighings) {
    if (!cancellation) {
      const kilograms = lines.reduce((sum, line) => sum + line.kilograms, 0);
      totals[centerId] = (totals[centerId] ?? 0) + kilograms;
    }
  }
  return totals;
}
