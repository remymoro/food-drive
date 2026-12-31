import { readFileSync } from 'node:fs';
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

  it('lists the centers and the product families', async () => {
    const directory = new PrismaDirectory(test.database);

    expect(await directory.centerIds()).toEqual(['demo-east', 'demo-north', 'demo-south']);
    expect(await directory.productFamilyIds()).toContain('demo-pasta');
  });

  it('knows the center of a store', async () => {
    const directory = new PrismaDirectory(test.database);

    expect(await directory.centerOfStore('demo-plaza')).toBe('demo-south');
    expect(await directory.centerOfStore('unknown')).toBeUndefined();
  });

  it('gives everything a name that says it is invented', async () => {
    const names = await test.query<{ name: string }>(`
      SELECT name FROM directory.center UNION ALL
      SELECT name FROM directory.store UNION ALL
      SELECT name FROM directory.product_family`);

    expect(names.length).toBeGreaterThan(10);
    expect(names.filter(({ name }) => !name.endsWith('(démo)'))).toEqual([]);
  });

  it('can be loaded twice', async () => {
    await test.query(DEMO);

    expect(await new PrismaDirectory(test.database).centerIds()).toHaveLength(3);
  });
});
