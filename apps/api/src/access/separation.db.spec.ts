import { CreateAccount } from '@food-drive/identity-application';
import { InMemoryCenters } from '@food-drive/identity-application/testing';
import { Argon2PasswordHasher, PrismaAccountRepository } from '@food-drive/identity-infrastructure';
import { SequentialIds } from '@food-drive/shared-application/testing';
import { createTestDatabase, type TestDatabase } from '@food-drive/shared-infrastructure/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { useRunningApi } from '../testing/running-api.js';

const password = 'correct horse';
const AT = "'2027-02-06T10:00:00Z'";
let test: TestDatabase;

/** Everything that belongs to north has its name in it, so a leak is easy to see. */
beforeAll(async () => {
  test = await createTestDatabase();
  await test.query(`
    INSERT INTO directory.center VALUES ('north', 'North'), ('south', 'South');
    INSERT INTO directory.store VALUES
      ('store-north', 'Store north', 'north'), ('store-south', 'Store south', 'south');
    INSERT INTO directory.product_family VALUES ('rice', 'Rice');
    INSERT INTO food_drive.food_drive
      (id, name, year, start_day, end_day, status, closure_requested)
      VALUES ('drive', 'Drive', 2027, '2027-02-05', '2027-03-15', 'running', false);`);
  for (const center of ['north', 'south']) {
    await test.query(`
      INSERT INTO food_drive.store_participation VALUES ('drive', 'store-${center}', '${center}');
      INSERT INTO food_drive.participation_event
        (food_drive_id, store_id, position, type, participates, by, at)
        VALUES ('drive', 'store-${center}', 0, 'answered', true, 'by-${center}', ${AT});
      INSERT INTO food_drive.center_progress VALUES ('drive', '${center}');
      INSERT INTO food_drive.center_progress_event
        (food_drive_id, center_id, position, type, reason, by, at)
        VALUES ('drive', '${center}', 0, 'reopened', 'Reason of ${center}', 'by-${center}', ${AT});
      INSERT INTO food_drive.weighing
        (id, food_drive_id, store_id, center_id, number, recorded_by, recorded_at)
        VALUES ('weighing-${center}', 'drive', 'store-${center}', '${center}', 1,
          'by-${center}', ${AT});
      INSERT INTO food_drive.weighing_line VALUES ('weighing-${center}', 0, 'rice', 5);`);
  }
  const create = new CreateAccount(
    new PrismaAccountRepository(test.database),
    new Argon2PasswordHasher(),
    new SequentialIds('account'),
    new InMemoryCenters(['north', 'south']),
  );
  await create.execute({ login: 'admin', password, role: { kind: 'administrator' } });
  for (const centerId of ['north', 'south']) {
    await create.execute({ login: centerId, password, role: { kind: 'center', centerId } });
  }
});
afterAll(() => test.drop());

const { call, routes } = useRunningApi(() => ({ database: test.database }));

async function readAs(login: string, path: string): Promise<[number, string]> {
  const signedIn = await call('/api/session', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ login, password }),
  });
  const cookie = signedIn.headers.getSetCookie()[0]?.split(';')[0] ?? '';
  const response = await call(path, { headers: { cookie } });
  return [response.status, await response.text()];
}

/**
 * What each route answers when south asks for what belongs to north. A new route must add
 * its line: the last test fails as long as one is missing.
 */
const FOR_ANOTHER_CENTER: Record<string, number> = {
  '/api/health': 200,
  '/api/session': 200,
  '/api/product-families': 200,
  '/api/food-drives': 200,
  '/api/food-drives/:foodDriveId/centers': 200,
  '/api/food-drives/:foodDriveId/stores': 200,
  '/api/food-drives/:foodDriveId/stores/:storeId/weighings': 404,
  '/api/food-drives/:foodDriveId/pending-centers': 403,
};
const ofNorth = (route: string) =>
  route.replace(':foodDriveId', 'drive').replace(':storeId', 'store-north');

describe('a center that asks for what belongs to another one', () => {
  it.each(Object.entries(FOR_ANOTHER_CENTER))('learns nothing from %s', async (route, status) => {
    const [answered, body] = await readAs('south', `${ofNorth(route)}?centerId=north`);

    expect(answered).toBe(status);
    expect(body).not.toMatch(/north/i);
  });

  // The routes of the administrator alone have no center as owner.
  const owned = Object.entries(FOR_ANOTHER_CENTER)
    .filter(([route, status]) => route.includes(':foodDriveId') && status !== 403)
    .map(([route]) => route);

  it.each(owned)(
    'would have learned something as its owner or as the administrator: %s',
    async (route) => {
      for (const login of ['north', 'admin']) {
        const [status, body] = await readAs(login, ofNorth(route));
        expect(status).toBe(200);
        expect(body).toMatch(/north/i);
        expect(body).not.toMatch(/by-/);
      }
    },
  );

  it('is tried on every route that reads', () => {
    const reading = routes()
      .filter(({ method }) => method === 'GET')
      .map(({ path }) => path);

    expect(Object.keys(FOR_ANOTHER_CENTER).sort()).toEqual(reading.sort());
  });
});
