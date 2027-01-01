import { CreateAccount } from '@food-drive/identity-application';
import { InMemoryCenters } from '@food-drive/identity-application/testing';
import { Argon2PasswordHasher, PrismaAccountRepository } from '@food-drive/identity-infrastructure';
import { SequentialIds } from '@food-drive/shared-application/testing';
import { createTestDatabase, type TestDatabase } from '@food-drive/shared-infrastructure/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { useRunningApi } from '../testing/running-api.js';

const password = 'correct horse';
const AT = "'2020-01-10T10:00:00Z'";
let test: TestDatabase;

/** The drive started long ago for the clock of the machine: it can be started at once. */
beforeAll(async () => {
  test = await createTestDatabase();
  await test.query(`
    INSERT INTO directory.center VALUES ('north', 'North'), ('south', 'South');
    INSERT INTO directory.store (id, name, center_id, street, postal_code, city) VALUES
      ('market', 'Market', 'north', '1 Main Street', '00100', 'Lowtown');
    INSERT INTO directory.product_family VALUES ('starches', 'Starches');
    INSERT INTO directory.product (id, code, name, product_family_id)
      VALUES ('rice', 'D000214', 'Long rice', 'starches');
    INSERT INTO food_drive.food_drive
      (id, name, year, start_day, end_day, status, closure_requested)
      VALUES ('drive', 'Drive', 2020, '2020-02-05', '2099-03-15', 'preparation', false);
    INSERT INTO food_drive.store_participation VALUES ('drive', 'market', 'north');
    INSERT INTO food_drive.participation_event
      (food_drive_id, store_id, position, type, participates, by, at)
      VALUES ('drive', 'market', 0, 'answered', true, 'north', ${AT});`);
  const create = new CreateAccount(
    new PrismaAccountRepository(test.database),
    new Argon2PasswordHasher(),
    new SequentialIds('account'),
    new InMemoryCenters(['north']),
  );
  await create.execute({ login: 'admin', password, role: { kind: 'administrator' } });
  await create.execute({ login: 'north', password, role: { kind: 'center', centerId: 'north' } });
});
afterAll(() => test.drop());

const { call } = useRunningApi(() => ({ database: test.database }));

async function as(login: string, method: string, path: string): Promise<[number, unknown]> {
  const signedIn = await call('/api/session', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ login, password }),
  });
  const cookie = signedIn.headers.getSetCookie()[0]?.split(';')[0] ?? '';
  const response = await call(path, { method, headers: { cookie } });
  const text = await response.text();
  return [response.status, text === '' ? undefined : JSON.parse(text)];
}
const drive = () => test.query('SELECT status, closure_requested FROM food_drive.food_drive');

/** Everything the business keeps: a refused action leaves all of it as it was. */
async function business(): Promise<unknown[]> {
  const tables = await test.query<{ name: string }>(
    `SELECT tablename AS name FROM pg_tables WHERE schemaname = 'food_drive' ORDER BY 1`,
  );
  return Promise.all(
    tables.map(async ({ name }) => [
      name,
      await test.query(`SELECT * FROM food_drive.${name} AS t ORDER BY t::text`),
    ]),
  );
}

/** A second POST is refused with this code, and changes nothing. */
async function refusedAgain(path: string, code: string): Promise<void> {
  const before = await business();
  expect(await as('admin', 'POST', path)).toEqual([422, { code }]);
  expect(await business()).toEqual(before);
}

/** One story: each step starts where the one before it ended. */
describe('the administrator', () => {
  it('sees which centers have not validated their list', async () => {
    expect(await as('admin', 'GET', '/api/food-drives/drive/pending-centers')).toEqual([
      200,
      ['north', 'south'],
    ]);

    await test.query(`
      INSERT INTO food_drive.store_list_validation VALUES ('drive', 'north', 'north', ${AT})`);

    expect(await as('admin', 'GET', '/api/food-drives/drive/pending-centers')).toEqual([
      200,
      ['south'],
    ]);
  });

  it('cannot close a food drive that has not started', async () => {
    expect(await as('admin', 'POST', '/api/food-drives/drive/approve-closure')).toEqual([
      422,
      { code: 'food-drive-not-running' },
    ]);
  });

  it('is the only one who starts it, and every center is told', async () => {
    const [refused] = await as('north', 'POST', '/api/food-drives/drive/start');
    expect([refused, await drive()]).toEqual([
      403,
      [{ status: 'preparation', closure_requested: false }],
    ]);

    expect(await as('admin', 'POST', '/api/food-drives/drive/start')).toEqual([204, undefined]);

    expect(await drive()).toEqual([{ status: 'running', closure_requested: false }]);
    expect(
      await test.query('SELECT center_id FROM food_drive.notification ORDER BY center_id'),
    ).toEqual([{ center_id: 'north' }, { center_id: 'south' }]);
    await refusedAgain('/api/food-drives/drive/start', 'food-drive-not-in-preparation');
  });

  it('forces the end of a center, which asks for the closure', async () => {
    const path = '/api/food-drives/drive/centers/north/force-completion';
    expect((await as('north', 'POST', path))[0]).toBe(403);

    expect(await as('admin', 'POST', path)).toEqual([204, undefined]);

    expect(await drive()).toEqual([{ status: 'running', closure_requested: true }]);
    expect(
      await test.query('SELECT type, by FROM food_drive.center_progress_event'),
    ).toEqual([{ type: expect.stringMatching(/forced/), by: 'account-1' }]);
    await refusedAgain(path, 'center-already-completed');
  });

  it('is the only one who approves the closure', async () => {
    const path = '/api/food-drives/drive/approve-closure';
    expect((await as('north', 'POST', path))[0]).toBe(403);

    expect(await as('admin', 'POST', path)).toEqual([204, undefined]);

    expect(await drive()).toEqual([{ status: 'finished', closure_requested: false }]);
    expect(await test.query('SELECT type, by FROM food_drive.closure_event')).toEqual([
      { type: 'closed', by: 'account-1' },
    ]);
    await refusedAgain(path, 'food-drive-not-running');
  });

  it('has each request written in the security log, refused ones included', async () => {
    await test.query('TRUNCATE identity.security_event');
    const paths = [
      '/api/food-drives/drive/start',
      '/api/food-drives/drive/centers/north/force-completion',
      '/api/food-drives/drive/approve-closure',
    ];

    for (const path of paths) {
      await as('admin', 'POST', path);
      await as('north', 'POST', path);
    }

    const written = await test.query(`
      SELECT account_id, action FROM identity.security_event
        WHERE type = 'administrator_acted' ORDER BY id`);
    // These ids were typed by the test: only those the program makes are kept.
    expect(written).toEqual(
      [
        'POST /api/food-drives/:foodDriveId/start',
        'POST /api/food-drives/:foodDriveId/centers/:centerId/force-completion',
        'POST /api/food-drives/:foodDriveId/approve-closure',
      ].map((action) => ({ account_id: 'account-1', action })),
    );
  });

  it('learns that a food drive does not exist', async () => {
    expect(await as('admin', 'POST', '/api/food-drives/other/start')).toEqual([
      404,
      { code: 'food-drive-not-found' },
    ]);
  });
});
