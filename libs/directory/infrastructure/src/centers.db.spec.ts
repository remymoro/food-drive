import { wireDirectory } from '@food-drive/directory-application';
import { SequentialIds } from '@food-drive/shared-application/testing';
import { type Database, inTransaction, openDatabase } from '@food-drive/shared-infrastructure';
import { createTestDatabase, type TestDatabase } from '@food-drive/shared-infrastructure/testing';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { prismaDirectoryAdapters, PrismaDirectoryTransaction } from './index.js';

const NORTH = {
  name: 'Centre Nord',
  street: '3 place de la Halle',
  postalCode: '00100',
  city: 'Ville-Basse',
  phone: '01 23 45 67 89',
  email: 'north@example.org',
};
const { street, postalCode, city } = NORTH;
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
});
beforeEach(() => test.query('DELETE FROM directory.center'));
afterAll(async () => {
  await otherDatabase.$disconnect();
  await test.drop();
});

describe('the centers in PostgreSQL', () => {
  it('come back as they were saved, in the order of their names', async () => {
    const north = await here.createCenter.execute(NORTH);
    const east = await here.createCenter.execute({ ...NORTH, name: 'Centre Est', phone: '', email: '' });

    expect(await there.listCenters.execute()).toEqual([
      { id: east, name: 'Centre Est', address: { street, postalCode, city } },
      {
        id: north,
        name: 'Centre Nord',
        address: { street, postalCode, city },
        phone: '01 23 45 67 89',
        email: 'north@example.org',
      },
    ]);
  });

  it('lose the phone that was emptied', async () => {
    const centerId = await here.createCenter.execute(NORTH);

    await here.editCenter.execute({ ...NORTH, centerId, phone: '' });

    expect(await test.query('SELECT phone, email FROM directory.center')).toEqual([
      { phone: null, email: 'north@example.org' },
    ]);
  });

  it('may have no address yet, but never half of one', async () => {
    await test.query("INSERT INTO directory.center (id, name) VALUES ('old', 'Old')");

    expect(await here.listCenters.execute()).toEqual([{ id: 'old', name: 'Old' }]);
    await expect(
      test.query("UPDATE directory.center SET street = '1 Main Street'"),
    ).rejects.toMatchObject({ constraint: 'center_address_check' });
  });

  it('are never created twice, even by two servers at once', async () => {
    const outcomes = await Promise.allSettled([
      here.createCenter.execute(NORTH),
      there.createCenter.execute(NORTH),
    ]);

    expect(outcomes.map(({ status }) => status).sort()).toEqual(['fulfilled', 'rejected']);
    expect(outcomes.find(({ status }) => status === 'rejected')).toMatchObject({
      reason: { code: 'center-duplicate' },
    });
  });
});

describe('a change of the directory', () => {
  it('gives up when another one takes too long, while the centers can still be read', async () => {
    await here.createCenter.execute(NORTH);
    const impatient = new PrismaDirectoryTransaction(otherDatabase, 200);

    await new PrismaDirectoryTransaction(test.database).run(async () => {
      await expect(impatient.run(async () => 'done')).rejects.toMatchObject({
        code: 'directory-busy',
      });
      expect(await there.listCenters.execute()).toHaveLength(1);
    });
  });

  it('is saved entirely or not at all', async () => {
    await expect(
      inTransaction(test.database, async () => {
        await here.createCenter.execute(NORTH);
        throw new Error('Power cut');
      }),
    ).rejects.toThrow('Power cut');

    expect(await here.listCenters.execute()).toEqual([]);
  });
});
