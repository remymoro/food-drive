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
    INSERT INTO directory.store VALUES ('market', 'Market', 'north');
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

/** One story: each step starts where the one before it ended. */
describe('the administrator', () => {
  it('sees which centers have not validated their list', async () => {
    expect(await as('admin', 'GET', '/api/food-drives/drive/pending-centers')).toEqual([
      200,
      ['north', 'south'],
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
  });

  it('forces the end of a center, which asks for the closure', async () => {
    const path = '/api/food-drives/drive/centers/north/force-completion';
    expect((await as('north', 'POST', path))[0]).toBe(403);

    expect(await as('admin', 'POST', path)).toEqual([204, undefined]);

    expect(await drive()).toEqual([{ status: 'running', closure_requested: true }]);
    expect(
      await test.query('SELECT type, by FROM food_drive.center_progress_event'),
    ).toEqual([{ type: expect.stringMatching(/forced/), by: 'account-1' }]);
  });

  it('is the only one who approves the closure', async () => {
    const path = '/api/food-drives/drive/approve-closure';
    expect((await as('north', 'POST', path))[0]).toBe(403);

    expect(await as('admin', 'POST', path)).toEqual([204, undefined]);

    expect(await drive()).toEqual([{ status: 'finished', closure_requested: false }]);
  });

  it('learns that a food drive does not exist', async () => {
    expect(await as('admin', 'POST', '/api/food-drives/other/start')).toEqual([
      404,
      { code: 'food-drive-not-found' },
    ]);
  });
});
