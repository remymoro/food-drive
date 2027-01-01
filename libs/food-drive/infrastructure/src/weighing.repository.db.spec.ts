import type { WeighingRepository } from '@food-drive/food-drive-application';
import { InMemoryWeighingRepository } from '@food-drive/food-drive-application/testing';
import { Weighing, type WeighingSnapshot } from '@food-drive/food-drive-domain';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { PrismaWeighingRepository } from './index.js';
import { useFoodDriveDatabase } from './testing/food-drive-database.js';

const test = useFoodDriveDatabase();

const BEANS = { productId: 'beans', productCode: 'B1', productFamilyId: 'canned' };
const PASTA = { productId: 'pasta', productCode: 'P1', productFamilyId: 'starches' };
beforeAll(() =>
  test.current.query(`
    INSERT INTO directory.product_family (id, name) VALUES ('canned', 'Canned'), ('starches', 'Starches');
    INSERT INTO directory.product (id, code, name, product_family_id)
      VALUES ('beans', 'B1', 'Beans', 'canned'), ('pasta', 'P1', 'Pasta', 'starches')`),
);

const weighing: WeighingSnapshot = {
  id: 'weighing-1',
  foodDriveId: 'drive-2027',
  storeId: 'store-1',
  centerId: 'center-1',
  number: 1,
  lines: [
    { ...PASTA, kilograms: 5 },
    { ...BEANS, kilograms: 13 },
    { ...PASTA, kilograms: 5 },
  ],
  recordedBy: 'center-1-account',
  recordedAt: '2027-02-06T10:00:00.123Z',
};
const cancellation = {
  reason: 'Wrong store',
  by: 'admin-1',
  at: '2027-02-06T11:00:00.000Z',
};

describe.each([
  ['in memory', () => new InMemoryWeighingRepository()],
  ['in PostgreSQL', () => new PrismaWeighingRepository(test.current.database)],
])('the weighings %s', (_, open) => {
  let weighings: WeighingRepository;
  const save = (change: Partial<WeighingSnapshot> = {}) =>
    weighings.save(Weighing.restore({ ...weighing, ...change }));
  const reload = async (id = 'weighing-1') => (await weighings.findById(id))?.toSnapshot();
  beforeEach(() => {
    weighings = open();
  });

  it('gives back the same weighing, its lines in order', async () => {
    await save();

    expect(await reload()).toEqual(weighing);
    expect(await reload('unknown')).toBeUndefined();
  });

  it('gives back a cancelled weighing with its reason', async () => {
    await save();
    await save({ cancellation });

    expect(await reload()).toEqual({ ...weighing, cancellation });
  });

  it('refuses a number that the store already used, even by a cancelled weighing', async () => {
    await save({ cancellation });

    await expect(save({ id: 'weighing-2' })).rejects.toMatchObject({ code: 'weighing-conflict' });
    expect(await reload('weighing-2')).toBeUndefined();
    expect(await reload()).toEqual({ ...weighing, cancellation });
  });

  it('refuses a new weighing whose id is already used, and changes nothing', async () => {
    await save({ cancellation });

    await expect(save({ number: 2 })).rejects.toMatchObject({ code: 'weighing-conflict' });
    expect(await reload()).toEqual({ ...weighing, cancellation });
  });

  it('only adds the cancellation: what was weighed never changes', async () => {
    await save();

    await save({
      storeId: 'store-2',
      centerId: 'center-2',
      number: 9,
      lines: [{ ...BEANS, kilograms: 99 }],
      recordedBy: 'someone-else',
      recordedAt: '2027-02-28T10:00:00.000Z',
      cancellation,
    });

    expect(await reload()).toEqual({ ...weighing, cancellation });
  });

  it('keeps the first of two cancellations', async () => {
    await save({ cancellation });

    await expect(
      save({ cancellation: { ...cancellation, reason: 'Again' } }),
    ).rejects.toMatchObject({ code: 'weighing-conflict' });
    expect(await reload()).toEqual({ ...weighing, cancellation });
  });

  it('accepts the same number for another store or another food drive', async () => {
    await save();
    await save({ id: 'weighing-2', storeId: 'store-2' });
    await save({ id: 'weighing-3', foodDriveId: 'drive-2028' });

    expect(await reload('weighing-3')).toBeDefined();
  });

  it('counts the weighings of a store and of a center', async () => {
    await save();
    await save({ id: 'weighing-2', number: 2, cancellation });
    await save({ id: 'weighing-3', storeId: 'store-2' });
    await save({ id: 'weighing-4', storeId: 'store-3', centerId: 'center-2' });
    await save({ id: 'weighing-5', foodDriveId: 'drive-2028' });

    expect(await weighings.countFor('drive-2027', 'store-1')).toBe(2);
    expect(await weighings.countActiveForStore('drive-2027', 'store-1')).toBe(1);
    expect(await weighings.countActiveForCenter('drive-2027', 'center-1')).toBe(2);
    expect(await weighings.countActiveForCenter('drive-2027', 'center-9')).toBe(0);
  });
});

it.each([0, -1, 2001])('the database refuses a line of %i kg', async (kilograms) => {
  await new PrismaWeighingRepository(test.current.database).save(Weighing.restore(weighing));

  await expect(
    test.current.query(`INSERT INTO food_drive.weighing_line
      (weighing_id, position, product_id, product_code, product_family_id, kilograms)
      VALUES ('weighing-1', 9, 'pasta', 'P1', 'starches', ${kilograms})`),
  ).rejects.toThrow('weighing_line_kilograms_check');
});

it.each([1, 2000])('the database accepts a line of %i kg', async (kilograms) => {
  const weighings = new PrismaWeighingRepository(test.current.database);
  const lines = [{ ...PASTA, kilograms }];

  await weighings.save(Weighing.restore({ ...weighing, lines }));

  expect((await weighings.findById('weighing-1'))?.toSnapshot().lines).toEqual(lines);
});

it('keeps one weighing when two arrive together with the same id or the same number', async () => {
  const weighings = new PrismaWeighingRepository(test.current.database);
  const together = (...changes: Partial<WeighingSnapshot>[]) =>
    Promise.allSettled(
      changes.map((change) => weighings.save(Weighing.restore({ ...weighing, ...change }))),
    );

  const results = [
    ...(await together({ id: 'a' }, { id: 'b' })),
    ...(await together({ id: 'c', number: 2 }, { id: 'c', number: 3 })),
  ];

  expect(results.filter(({ status }) => status === 'rejected')).toHaveLength(2);

  const kept = await test.current.query<{ id: string }>('SELECT id FROM food_drive.weighing');
  expect(kept).toHaveLength(2);
  const lines = await test.current.query('SELECT 1 FROM food_drive.weighing_line');
  expect(lines).toHaveLength(6);
});
