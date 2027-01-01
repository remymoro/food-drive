import { randomUUID } from 'node:crypto';
import { beforeAll, describe, expect, it } from 'vitest';
import { useTwoCenters } from '../testing/two-centers.js';

const { context, send } = useTwoCenters();
const RICE = { code: 'D000214', subfamily: 'Long rice', productFamilyId: 'rice' };

beforeAll(() =>
  context.test.query(`INSERT INTO directory.product (id, code, subfamily, product_family_id)
    VALUES ('long-rice', 'D000214', 'Long rice', 'rice')`),
);

describe('the products, for a center as for the administrator', () => {
  it.each(['north', 'admin'] as const)('are read by %s', async (login) => {
    expect(await send(login, 'GET', '/api/products')).toEqual([200, JSON.stringify([RICE])]);
    expect(await send(login, 'GET', '/api/products/d000214')).toEqual([200, JSON.stringify(RICE)]);
  });

  it('say so when a code is unknown', async () => {
    expect(await send('north', 'GET', '/api/products/D999999')).toEqual([
      404,
      '{"code":"product-not-found"}',
    ]);
  });

  it('give a family that a weighing accepts', async () => {
    const [, body] = await send('north', 'GET', '/api/products/D000214');
    const { productFamilyId } = JSON.parse(body) as typeof RICE;

    const [status] = await send(
      'north',
      'PUT',
      `/api/food-drives/drive/stores/store-north/weighings/${randomUUID()}`,
      { lines: [{ productFamilyId, kilograms: 3 }] },
    );

    expect(status).toBe(200);
  });
});
