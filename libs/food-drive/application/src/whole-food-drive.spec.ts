import type { WeighingSnapshot } from '@food-drive/food-drive-domain';
import { expect, it } from 'vitest';
import {
  AddStoreDuringFoodDrive,
  ApproveClosure,
  CancelClosureRequest,
  CancelWeighing,
  CompleteCenter,
  CorrectStoreAnswer,
  CreateFoodDrive,
  DeclareStoreParticipation,
  ForceCenterCompletion,
  ListPendingCenters,
  NotifyCentersOfStart,
  RecordWeighing,
  RemoveStoreDuringFoodDrive,
  ReopenCenter,
  ReopenFoodDrive,
  RequestClosure,
  StartFoodDrive,
  ValidateStoreList,
} from './index.js';
import {
  InMemoryCenterProgressRepository,
  InMemoryDirectory,
  InMemoryEventBus,
  InMemoryFoodDriveRepository,
  InMemoryFoodDriveTransaction,
  InMemoryNotificationRepository,
  InMemoryStoreListValidationRepository,
  InMemoryStoreParticipationRepository,
  InMemoryWeighingRepository,
  SequentialIds,
} from './testing/index.js';

const ADMIN = 'admin-1';

/**
 * Every use case, wired together as the application will do. The centers are
 * north (market and corner), south (plaza) and east (shop).
 */
function application() {
  let instant = '2027-01-10T09:00:00Z';
  const clock = { now: () => new Date(instant) };
  const transaction = new InMemoryFoodDriveTransaction();
  const drives = new InMemoryFoodDriveRepository();
  const stores = new InMemoryStoreParticipationRepository();
  const lists = new InMemoryStoreListValidationRepository();
  const weighings = new InMemoryWeighingRepository();
  const progresses = new InMemoryCenterProgressRepository();
  const notifications = new InMemoryNotificationRepository();
  const directory = new InMemoryDirectory(['north', 'south', 'east'])
    .attach('market', 'north')
    .attach('corner', 'north')
    .attach('plaza', 'south')
    .attach('shop', 'east');
  const events = new InMemoryEventBus();
  const requestClosure = new RequestClosure(drives, stores, progresses);
  events.subscribe('food-drive-started', new NotifyCentersOfStart(directory, notifications));
  events.subscribe('center-completed', requestClosure);
  events.subscribe('store-removed', requestClosure);
  events.subscribe('center-reopened', new CancelClosureRequest(drives));

  return {
    drives,
    stores,
    weighings,
    notifications,
    events,
    at: (next: string) => {
      instant = next;
    },
    create: new CreateFoodDrive(drives, new SequentialIds('drive'), clock),
    declare: new DeclareStoreParticipation(drives, stores, directory, clock),
    validate: new ValidateStoreList(drives, lists, directory, clock),
    pending: new ListPendingCenters(drives, lists, directory),
    correct: new CorrectStoreAnswer(drives, stores, directory, clock),
    start: new StartFoodDrive(drives, stores, clock, events),
    add: new AddStoreDuringFoodDrive(drives, stores, progresses, directory, clock, events),
    remove: new RemoveStoreDuringFoodDrive(drives, stores, weighings, clock, events),
    record: new RecordWeighing(
      transaction,
      drives,
      stores,
      weighings,
      progresses,
      directory,
      clock,
    ),
    cancel: new CancelWeighing(drives, weighings, progresses, clock),
    complete: new CompleteCenter(drives, stores, progresses, weighings, directory, clock, events),
    force: new ForceCenterCompletion(drives, stores, progresses, directory, clock, events),
    reopenCenter: new ReopenCenter(drives, stores, progresses, directory, clock, events),
    approve: new ApproveClosure(drives, stores, progresses, clock),
    reopen: new ReopenFoodDrive(drives, clock),
  };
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

it('runs a whole food drive, from its creation to a corrected closure', async () => {
  const app = application();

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
      lines: [{ productFamilyId: 'canned', kilograms }],
      recordedBy: centerId,
    });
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
  app.at('2027-02-05T08:00:00Z');
  await app.start.execute(foodDriveId);
  expect((await drive())?.status).toBe('running');
  expect(app.notifications.all().map(({ centerId }) => centerId)).toEqual([
    'north',
    'south',
    'east',
  ]);

  // February: weighings, one sent twice, one entered by mistake.
  app.at('2027-02-06T10:00:00Z');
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
  app.at('2027-03-15T20:00:00Z');
  await done('north');
  await done('south');
  expect((await drive())?.closureRequested).toBeUndefined();
  app.at('2027-03-16T09:00:00Z');
  await expect(weigh('east', 'shop', 'w-6', 1)).rejects.toMatchObject({
    code: 'food-drive-entry-closed',
  });
  await app.force.execute({ foodDriveId, centerId: 'east', forcedBy: ADMIN });
  expect((await drive())?.closureRequested).toBe(true);
  await app.approve.execute({ foodDriveId, approvedBy: ADMIN });
  expect((await drive())?.status).toBe('finished');
  expect(kilogramsByCenter(app.weighings.all())).toEqual({ north: 43, south: 20, east: 5 });

  // 20 March: south finds forgotten parcels. Only south opens again.
  app.at('2027-03-20T10:00:00Z');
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
  expect((await drive())?.status).toBe('correcting');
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
  expect(closed?.status).toBe('finished');
  expect(closed?.closureHistory?.map(({ type, at }) => [type, at.slice(0, 10)])).toEqual([
    ['closed', '2027-03-16'],
    ['reopened', '2027-03-20'],
    ['closed', '2027-03-20'],
  ]);
  expect(kilogramsByCenter(app.weighings.all())).toEqual({ north: 43, south: 24, east: 5 });
  expect(app.weighings.all().map(({ id }) => id)).toEqual(['w-1', 'w-2', 'w-3', 'w-4', 'w-5', 'w-7']);
  const corner = await app.stores.find(foodDriveId, 'corner');
  expect(corner?.toSnapshot().history.map(({ type }) => type)).toEqual([
    'answered',
    'corrected',
    'removed',
  ]);
  expect(app.events.published().map(({ type }) => type)).toEqual([
    'food-drive-started',
    'store-removed',
    'center-completed',
    'center-completed',
    'center-completed',
    'center-reopened',
    'center-completed',
  ]);
});
