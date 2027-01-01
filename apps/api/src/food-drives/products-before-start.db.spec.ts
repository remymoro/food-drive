import { beforeEach, describe, expect, it } from 'vitest';
import { useTwoCenters } from '../testing/two-centers.js';

const { context, send } = useTwoCenters();
const NEXT = '/api/food-drives/next';
const json = async (path: string) => {
  const [status, text] = await send('admin', 'GET', `${NEXT}/${path}`);
  return [status, JSON.parse(text)];
};

/** A food drive that can start at once. The directory has a product that nobody else can place. */
beforeEach(() =>
  context.test.query(`
    DELETE FROM food_drive.notification WHERE food_drive_id = 'next';
    DELETE FROM food_drive.catalog_product WHERE food_drive_id = 'next';
    DELETE FROM food_drive.food_drive_catalog WHERE food_drive_id = 'next';
    DELETE FROM food_drive.participation_event WHERE food_drive_id = 'next';
    DELETE FROM food_drive.store_participation WHERE food_drive_id = 'next';
    DELETE FROM food_drive.food_drive WHERE id = 'next';
    DELETE FROM directory.product WHERE id = 'other';
    INSERT INTO directory.product (id, code, name, product_family_id)
      VALUES ('other', 'D000099', 'Other starches', 'starches');
    INSERT INTO food_drive.food_drive
      (id, name, year, start_day, end_day, status, closure_requested)
      VALUES ('next', 'Next', 2020, '2020-02-05', '2099-03-15', 'preparation', false);
    INSERT INTO food_drive.store_participation VALUES ('next', 'store-north', 'north');
    INSERT INTO food_drive.participation_event
      (food_drive_id, store_id, position, type, participates, by, at)
      VALUES ('next', 'store-north', 0, 'answered', true, 'x', '2020-01-10T10:00:00Z')`),
);

describe('the products that the administrator checks before the start', () => {
  it('are exactly those that the start freezes', async () => {
    const before = await json('products-before-start');
    expect(before).toEqual([
      200,
      [
        { id: 'other', code: 'D000099', name: 'Other starches', productFamilyId: 'starches' },
        { id: 'rice', code: 'D000214', name: 'Long rice', productFamilyId: 'starches' },
      ],
    ]);

    expect(await send('admin', 'POST', `${NEXT}/start`)).toEqual([204, '']);

    expect(await json('products')).toEqual(before);
    expect(await json('products-before-start')).toEqual([
      422,
      { code: 'food-drive-not-in-preparation' },
    ]);
  });

  it('are only a reminder: the start asks neither for a reading nor for an "other" product', async () => {
    await context.test.query("DELETE FROM directory.product WHERE id = 'other'");

    expect(await send('admin', 'POST', `${NEXT}/start`)).toEqual([204, '']);

    expect((await json('products'))[1]).toHaveLength(1);
  });
});
