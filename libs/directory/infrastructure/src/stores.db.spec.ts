import { wireDirectory } from '@food-drive/directory-application';
import { SequentialIds } from '@food-drive/shared-application/testing';
import { type Database, openDatabase } from '@food-drive/shared-infrastructure';
import { createTestDatabase, type TestDatabase } from '@food-drive/shared-infrastructure/testing';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { prismaDirectoryAdapters } from './index.js';

const MARKET = {
  centerId: 'north',
  name: 'Marché',
  street: '18 rue du Four',
  postalCode: '00100',
  city: 'Ville-Basse',
  phone: '01 23 45 67 89',
  email: 'market@example.org',
};
const { street, postalCode, city } = MARKET;
let test: TestDatabase;
let otherDatabase: Database;
const serverOn = (database: Database, name: string) =>
  wireDirectory(prismaDirectoryAdapters(database, new SequentialIds(name)));
let here: ReturnType<typeof serverOn>;
let there: ReturnType<typeof serverOn>;

beforeAll(async () => {
  test = await createTestDatabase();
  otherDatabase = openDatabase(test.url);
  here = serverOn(test.database, 'here');
  there = serverOn(otherDatabase, 'there');
  await test.query(`INSERT INTO directory.center (id, name) VALUES ('north', 'North')`);
});
beforeEach(() => test.query('DELETE FROM directory.store'));
afterAll(async () => {
  await otherDatabase.$disconnect();
  await test.drop();
});

describe('the stores in PostgreSQL', () => {
  it('come back as they were saved, without the contacts that were emptied', async () => {
    const storeId = await here.createStore.execute(MARKET);
    const saved = { id: storeId, centerId: 'north', address: { street, postalCode, city } };
    expect(await there.listStores.execute()).toEqual([
      { ...saved, name: 'Marché', phone: '01 23 45 67 89', email: 'market@example.org' },
    ]);

    await here.editStore.execute({ ...MARKET, storeId, name: 'Marché du Four', phone: '' });

    expect(await there.listStores.execute()).toEqual([
      { ...saved, name: 'Marché du Four', email: 'market@example.org' },
    ]);
  });

  it('are never created twice, even by two servers at once', async () => {
    const outcomes = await Promise.allSettled([
      here.createStore.execute(MARKET),
      there.createStore.execute(MARKET),
    ]);

    expect(outcomes.map(({ status }) => status).sort()).toEqual(['fulfilled', 'rejected']);
    expect(outcomes.find(({ status }) => status === 'rejected')).toMatchObject({
      reason: { code: 'store-duplicate' },
    });
  });
});
