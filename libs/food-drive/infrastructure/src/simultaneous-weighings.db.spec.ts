import { RecordWeighing } from '@food-drive/food-drive-application';
import { Reason, Signature, StoreParticipation } from '@food-drive/food-drive-domain';
import { FixedClock } from '@food-drive/shared-application/testing';
import { type Database, openDatabase } from '@food-drive/shared-infrastructure';
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';
import {
  PrismaCenterProgressRepository,
  PrismaFoodDriveCatalogRepository,
  PrismaFoodDriveRepository,
  PrismaFoodDriveTransaction,
  PrismaStoreParticipationRepository,
  PrismaWeighingRepository,
} from './index.js';
import { freezeCatalogs, useFoodDriveDatabase } from './testing/food-drive-database.js';

const test = useFoodDriveDatabase();
const now = new Date('2027-02-06T10:00:00Z');
let otherServer: Database;

beforeAll(async () => {
  otherServer = openDatabase(test.current.url);
  await test.current.query(`
    INSERT INTO directory.product_family (id, name) VALUES ('starches', 'Starches');
    INSERT INTO directory.product (id, code, name, product_family_id)
      VALUES ('rice', 'R1', 'Rice', 'starches')`);
});
beforeEach(async () => {
  await freezeCatalogs(test.current);
  const store = StoreParticipation.open({
    foodDriveId: 'drive-2027',
    storeId: 'store-1',
    managingCenterId: 'center-1',
  });
  store.answer(true, Signature.create('manager-1', now));
  await new PrismaStoreParticipationRepository(test.current.database).save(store);
});
afterAll(() => otherServer.$disconnect());

const command = {
  weighingId: 'weighing-1',
  foodDriveId: 'drive-2027',
  centerId: 'center-1',
  storeId: 'store-1',
  lines: [{ productId: 'rice', kilograms: 5 }],
  recordedBy: 'center-1-account',
};

/** Records on one of two servers in turn, as if they shared the work. */
function record(change: Partial<typeof command> = {}, turn = 0) {
  const database = turn % 2 === 0 ? test.current.database : otherServer;
  return new RecordWeighing(
    new PrismaFoodDriveTransaction(database),
    new PrismaFoodDriveRepository(database),
    new PrismaStoreParticipationRepository(database),
    new PrismaWeighingRepository(database),
    new PrismaCenterProgressRepository(database),
    new PrismaFoodDriveCatalogRepository(database),
    new FixedClock(now.toISOString()),
  ).execute({ ...command, ...change });
}

const together = <Result>(howMany: number, action: (turn: number) => Promise<Result>) =>
  Promise.all(Array.from({ length: howMany }, (_, turn) => action(turn)));

const numbersFrom = (first: number, howMany: number) =>
  Array.from({ length: howMany }, (_, index) => first + index);

it('gives a number of its own to each weighing of a store', async () => {
  const recorded = await together(20, (turn) => record({ weighingId: `weighing-${turn}` }, turn));

  const numbers = recorded.map(({ number }) => number).sort((a, b) => a - b);
  expect(numbers).toEqual(numbersFrom(1, 20));
  const weighings = new PrismaWeighingRepository(test.current.database);
  expect(await weighings.countActiveForStore('drive-2027', 'store-1')).toBe(20);
});

it('never gives the number of a cancelled weighing again', async () => {
  const weighings = new PrismaWeighingRepository(test.current.database);
  await record();
  const cancelled = await weighings.findById('weighing-1');
  cancelled?.cancel(Reason.create('Wrong store'), Signature.create('admin-1', now));

  const [, ...recorded] = await Promise.all([
    cancelled && weighings.save(cancelled),
    record({ weighingId: 'weighing-2' }),
    record({ weighingId: 'weighing-3' }, 1),
  ]);

  const numbers = recorded.map(({ number }) => number).sort((a, b) => a - b);
  expect(numbers).toEqual([2, 3]);
});

it('records once a weighing sent several times at the very same time', async () => {
  const answers = await together(10, (turn) => record({}, turn));

  expect(answers).toEqual(answers.map(() => ({ id: 'weighing-1', number: 1 })));
  const weighings = new PrismaWeighingRepository(test.current.database);
  expect(await weighings.countFor('drive-2027', 'store-1')).toBe(1);
});

it('keeps one of two different weighings that arrive with the same id', async () => {
  const contents = [5, 6].map((kilograms) => [{ productId: 'rice', kilograms }]);

  const results = await Promise.allSettled(
    contents.map((lines, turn) => record({ lines }, turn)),
  );

  const refused = results.filter((result) => result.status === 'rejected');
  expect(refused.map(({ reason }) => reason.code)).toEqual(['weighing-already-recorded']);
  const kept = await new PrismaWeighingRepository(test.current.database).findById('weighing-1');
  const [line] = contents[results.findIndex(({ status }) => status === 'fulfilled')] ?? [];
  expect(kept?.toSnapshot().lines).toEqual([
    { ...line, productCode: 'R1', productFamilyId: 'starches' },
  ]);
});
