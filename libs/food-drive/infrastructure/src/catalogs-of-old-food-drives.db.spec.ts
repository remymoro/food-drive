import { createTestDatabase, type TestDatabase } from '@food-drive/shared-infrastructure/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { PrismaFoodDriveCatalogRepository } from './index.js';

let test: TestDatabase;
beforeEach(async () => {
  test = await createTestDatabase(
    undefined,
    '20270101110000_freeze_the_products_of_a_food_drive',
  );
  await test.query(`
    INSERT INTO food_drive.food_drive
      (id, name, year, start_day, end_day, status, closure_requested) VALUES
      ('finished', 'F', 2025, '2025-02-05', '2025-03-15', 'finished', false),
      ('running', 'R', 2026, '2026-02-05', '2026-03-15', 'running', false),
      ('preparation', 'P', 2027, '2027-02-05', '2027-03-15', 'preparation', false)`);
});
afterEach(() => test.drop());

const products = () =>
  test.query(`
    INSERT INTO directory.product_family (id, name) VALUES ('canned', 'C'), ('starches', 'S');
    INSERT INTO directory.product (id, code, name, product_family_id) VALUES
      ('beans', 'B2', 'Beans', 'starches'),
      ('pasta', 'P1', 'Pasta', 'starches'),
      ('honey', 'B1', 'Honey', 'canned')`);
const weigh = (number: number, code: string, family: string) =>
  test.query(`
    INSERT INTO food_drive.weighing
      (id, food_drive_id, store_id, center_id, number, recorded_by, recorded_at)
      VALUES ('w-${number}', 'finished', 'market', 'north', ${number}, 'x', '2025-02-0${number}');
    INSERT INTO food_drive.weighing_line
      (weighing_id, position, product_id, product_code, product_family_id, kilograms)
      VALUES ('w-${number}', 0, 'beans', '${code}', '${family}', 5)`);
const catalogOf = async (foodDriveId: string) =>
  (await new PrismaFoodDriveCatalogRepository(test.database).find(foodDriveId))?.toSnapshot();

/** These food drives started when nobody kept their products. */
describe('a food drive that started before the catalogs', () => {
  it('receives the products of today, and no date: nobody knows what it had at its start', async () => {
    await products();

    await test.update();

    expect(await catalogOf('running')).toEqual({
      foodDriveId: 'running',
      products: [
        { id: 'beans', code: 'B2', familyId: 'starches' },
        { id: 'honey', code: 'B1', familyId: 'canned' },
        { id: 'pasta', code: 'P1', familyId: 'starches' },
      ],
    });
    expect(await catalogOf('preparation')).toBeUndefined();
  });

  it('keeps what its weighings wrote down, before what the directory says today', async () => {
    await products();
    await weigh(1, 'B0', 'starches');
    await weigh(2, 'B1', 'canned');
    const before = await test.query('SELECT * FROM food_drive.weighing_line ORDER BY 1');

    await test.update();

    // B1 was the code of the beans that year: it cannot also be the one of the honey.
    expect((await catalogOf('finished'))?.products).toEqual([
      { id: 'beans', code: 'B1', familyId: 'canned' },
      { id: 'pasta', code: 'P1', familyId: 'starches' },
    ]);
    expect(await test.query('SELECT * FROM food_drive.weighing_line ORDER BY 1')).toEqual(before);
  });

  it('has no catalog when there is no product at all, rather than an empty one', async () => {
    await test.update();

    expect(await catalogOf('running')).toBeUndefined();
  });
});
