import { readFileSync } from 'node:fs';
import { ProductCode } from '@food-drive/food-drive-domain';
import { createTestDatabase, type TestDatabase } from '@food-drive/shared-infrastructure/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaDirectory } from './index.js';

const DEMO = readFileSync(
  new URL('../../../../tools/demo-data/demo-data.sql', import.meta.url),
  'utf8',
);

describe('the directory, with the invented data', () => {
  let test: TestDatabase;
  beforeAll(async () => {
    test = await createTestDatabase();
    await test.query(DEMO);
  });
  afterAll(() => test.drop());

  it('lists the centers and the products', async () => {
    const directory = new PrismaDirectory(test.database);

    expect(await directory.centerIds()).toEqual(['demo-east', 'demo-north', 'demo-south']);
    const products = await directory.products();
    expect(products).toHaveLength(6);
    expect(products).toContainEqual({
      id: 'demo-spaghetti',
      code: 'D000123',
      name: 'Spaghettis (démo)',
      familyId: 'demo-pasta',
    });
  });

  it('knows the center of a store', async () => {
    const directory = new PrismaDirectory(test.database);

    expect(await directory.centerOfStore('demo-plaza')).toBe('demo-south');
    expect(await directory.centerOfStore('unknown')).toBeUndefined();
  });

  it('lists every store, with its center', async () => {
    const stores = await new PrismaDirectory(test.database).stores();

    const [count] = await test.query<{ count: number }>(
      'SELECT count(*)::int AS count FROM directory.store',
    );
    expect(stores).toHaveLength(count?.count ?? 0);
    expect(stores).toContainEqual({ id: 'demo-plaza', centerId: 'demo-south' });
  });

  it('gives everything a name that says it is invented', async () => {
    const names = await test.query<{ name: string }>(`
      SELECT name FROM directory.center UNION ALL
      SELECT name FROM directory.store UNION ALL
      SELECT name FROM directory.product_family UNION ALL
      SELECT name FROM directory.product`);

    expect(names.length).toBeGreaterThan(10);
    expect(names.filter(({ name }) => !name.endsWith('(démo)'))).toEqual([]);
  });

  it('gives each store an address, different even when the name is not', async () => {
    const stores = await test.query<{ name: string; address: string }>(
      `SELECT name, concat_ws(', ', street, postal_code, city) AS address FROM directory.store`,
    );

    const names = new Set(stores.map(({ name }) => name));
    expect(names.size).toBeLessThan(stores.length);
    expect(new Set(stores.map(({ address }) => address)).size).toBe(stores.length);
  });

  it('has products, each one in a family', async () => {
    const products = await test.query(`SELECT code, product_family_id FROM directory.product
      WHERE code IN ('D000123', 'D000214') ORDER BY code`);

    expect(products).toEqual([
      { code: 'D000123', product_family_id: 'demo-pasta' },
      { code: 'D000214', product_family_id: 'demo-rice' },
    ]);
  });

  it.each([
    ['the same code twice', "('p', 'D000123', 'Rice', 'demo-rice')", 'product_code_key'],
    ['an unknown family', "('p', 'X1', 'Rice', 'nowhere')", 'product_product_family_id_fkey'],
    ['an empty code', "('p', '', 'Rice', 'demo-rice')", 'product_code_check'],
    // The reader of bar codes and the keyboard must always lead to the same product.
    ['a code in small letters', "('p', 'd000999', 'Rice', 'demo-rice')", 'product_code_check'],
    ['a code with a space around', "('p', ' X1', 'Rice', 'demo-rice')", 'product_code_check'],
  ])('refuses %s', async (_, product, rule) => {
    await expect(
      test.query(`INSERT INTO directory.product (id, code, name, product_family_id)
        VALUES ${product}`),
    ).rejects.toMatchObject({ constraint: rule });
  });

  it('accepts the very same codes as the application', async () => {
    const characters = [
      ...Array.from({ length: 0x180 }, (_, index) => String.fromCharCode(index + 1)),
      ...['\u2003', '\u2028', '\u3000', '\ufeff', '\u0130', '\ufb01', '😀'],
    ];
    const codes = ['', ...characters.flatMap((one) => [one, `A${one}`, `${one}A`, `A${one}B`])];
    const [check] = await test.query<{ rule: string }>(`
      SELECT pg_get_expr(conbin, conrelid) AS rule FROM pg_constraint
      WHERE conname = 'product_code_check'`);

    const rows = await test.query<{ code: string; accepted: boolean }>(`
      SELECT code, ${check?.rule} AS accepted
      FROM json_array_elements_text('${JSON.stringify(codes).replaceAll("'", "''")}') AS t(code)`);

    expect(rows).toHaveLength(codes.length);
    const disagreements = rows.filter(
      ({ code, accepted }) => accepted !== (ProductCode.parse(code)?.value === code),
    );
    expect(disagreements).toEqual([]);
  });

  it('can be loaded twice', async () => {
    await test.query(DEMO);

    expect(await new PrismaDirectory(test.database).centerIds()).toHaveLength(3);
  });
});
