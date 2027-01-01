import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { useTwoCenters } from '../testing/two-centers.js';

const { send } = useTwoCenters();
const RICE = { id: 'rice', code: 'D000214', name: 'Long rice', productFamilyId: 'starches' };
const WEIGHINGS = '/api/food-drives/drive/stores/store-north/weighings';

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
});

describe('a product that was scanned', () => {
  const weigh = (line: object) =>
    send('north', 'PUT', `${WEIGHINGS}/${randomUUID()}`, { lines: [line] });

  it('is enough for a weighing: the API finds its code and its family', async () => {
    const [, found] = await send('north', 'GET', '/api/products/D000214');
    const { id } = JSON.parse(found) as typeof RICE;

    expect((await weigh({ productId: id, kilograms: 2.4 }))[0]).toBe(200);

    const [, kept] = await send('north', 'GET', WEIGHINGS);
    expect((JSON.parse(kept) as { lines: object[] }[]).at(-1)?.lines).toEqual([
      { productId: 'rice', productCode: 'D000214', productFamilyId: 'starches', kilograms: 3 },
    ]);
  });

  it('never brings its own family', async () => {
    expect(await weigh({ productId: 'rice', productFamilyId: 'canned', kilograms: 3 })).toEqual([
      400,
      '{"code":"request-invalid"}',
    ]);
  });

  it('must exist', async () => {
    expect(await weigh({ productId: 'unknown', kilograms: 3 })).toEqual([
      404,
      '{"code":"product-not-found"}',
    ]);
  });
});
