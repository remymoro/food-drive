import { CreateAccount } from '@food-drive/identity-application';
import { InMemoryCenters } from '@food-drive/identity-application/testing';
import { Argon2PasswordHasher, PrismaAccountRepository } from '@food-drive/identity-infrastructure';
import { SequentialIds } from '@food-drive/shared-application/testing';
import { createTestDatabase, type TestDatabase } from '@food-drive/shared-infrastructure/testing';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { useRunningApi } from '../testing/running-api.js';

const password = 'correct horse';
type Login = 'admin' | 'north' | 'south';
let test: TestDatabase;

beforeAll(async () => {
  test = await createTestDatabase();
  await test.query(`
    INSERT INTO directory.center VALUES ('north', 'North'), ('south', 'South');
    INSERT INTO directory.store (id, name, center_id, street, postal_code, city) VALUES
      ('market', 'Market', 'north', '1 Main Street', '00100', 'Lowtown'),
      ('corner', 'Corner', 'north', '2 Main Street', '00100', 'Lowtown'),
      ('plaza', 'Plaza', 'south', '3 Main Street', '00100', 'Lowtown');`);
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
/** Every test starts from a food drive in preparation that nobody answered. */
beforeEach(() =>
  test.query(`
    DELETE FROM food_drive.notification;
    DELETE FROM food_drive.participation_event;
    DELETE FROM food_drive.store_participation;
    DELETE FROM food_drive.store_list_validation;
    DELETE FROM food_drive.food_drive;
    INSERT INTO food_drive.food_drive
      (id, name, year, start_day, end_day, status, closure_requested)
      VALUES ('drive', 'Drive', 2099, '2099-02-05', '2099-03-15', 'preparation', false)`),
);
afterAll(() => test.drop());

const { call } = useRunningApi(() => ({ database: test.database }));

async function send(login: Login, method: string, path: string, body?: unknown) {
  const headers = { 'content-type': 'application/json' };
  const signedIn = await call('/api/session', {
    method: 'POST',
    headers,
    body: JSON.stringify({ login, password }),
  });
  const cookie = signedIn.headers.getSetCookie()[0]?.split(';')[0] ?? '';
  const response = await call(path, {
    method,
    headers: { cookie, ...(body !== undefined && headers) },
    ...(body !== undefined && { body: JSON.stringify(body) }),
  });
  const text = await response.text();
  return [response.status, text === '' ? undefined : JSON.parse(text)] as const;
}
const DRIVE = '/api/food-drives/drive';
const DONE = [204, undefined];
const answer = (login: Login, store: string, body: unknown = { participates: true }) =>
  send(login, 'PUT', `${DRIVE}/stores/${store}/participation`, body);
const events = () =>
  test.query(
    'SELECT store_id, type, participates, by FROM food_drive.participation_event ORDER BY 1, position',
  );

describe('the answer of a store', () => {
  it('is given by its center, and signed with its account', async () => {
    expect(await answer('north', 'market')).toEqual(DONE);

    expect(await events()).toEqual([
      { store_id: 'market', type: 'answered', participates: true, by: 'account-2' },
    ]);
  });

  it.each([
    ['before', async () => {}],
    ['after', () => answer('north', 'market')],
  ])('cannot be given by another center, %s its own has answered', async (_, prepare) => {
    await prepare();
    const before = await events();

    const [status] = await answer('south', 'market', { participates: false });

    expect(status).toBe(403);
    expect(await events()).toEqual(before);
  });

  it.each([
    ['nothing', {}],
    ['a text', { participates: 'yes' }],
    ['the name of a center', { participates: true, centerId: 'north' }],
    ['a list', []],
  ])('is refused when the request holds %s', async (_, body) => {
    expect(await answer('north', 'market', body)).toEqual([400, { code: 'request-invalid' }]);
    expect(await events()).toEqual([]);
  });
});

describe('the list of a center', () => {
  const validate = (login: Login, body?: unknown) =>
    send(login, 'POST', `${DRIVE}/store-list/validate`, body);
  const validations = () =>
    test.query('SELECT center_id, by FROM food_drive.store_list_validation');

  it('is validated by the center of the session, once', async () => {
    expect(await validate('north')).toEqual([422, { code: 'store-list-incomplete' }]);
    await answer('north', 'market');
    await answer('north', 'corner', { participates: false });

    expect(await validate('north')).toEqual(DONE);
    expect(await validate('north')).toEqual([422, { code: 'store-list-already-validated' }]);

    expect(await validations()).toEqual([{ center_id: 'north', by: 'account-2' }]);
    expect(await send('admin', 'GET', `${DRIVE}/pending-centers`)).toEqual([200, ['south']]);
  });

  it('is then closed for the center, and no longer offered to it', async () => {
    await answer('north', 'market');
    await answer('north', 'corner');
    await validate('north');

    expect(await answer('north', 'market', { participates: false })).toEqual([
      422,
      { code: 'store-list-closed' },
    ]);
    expect(await send('north', 'GET', `${DRIVE}/possible-actions`)).toEqual([
      200,
      { foodDrive: [], centers: [{ id: 'north', actions: [] }] },
    ]);
  });

  it('is validated by the administrator when its center stays silent', async () => {
    const validateFor = () => send('admin', 'POST', `${DRIVE}/centers/north/store-list/validate`);
    const correct = (store: string) =>
      send('admin', 'POST', `${DRIVE}/stores/${store}/correction`, {
        participates: false,
        reason: 'No news from the center',
      });
    await correct('market');
    expect(await validateFor()).toEqual([422, { code: 'store-list-incomplete' }]);
    await correct('corner');

    expect(await validateFor()).toEqual(DONE);

    expect(await validations()).toEqual([{ center_id: 'north', by: 'account-1' }]);
  });

  it('is asked for by the administrator, and the center reads it', async () => {
    const remind = () => send('admin', 'POST', `${DRIVE}/centers/north/reminder`);

    expect(await remind()).toEqual(DONE);
    expect(await remind()).toEqual([422, { code: 'reminder-not-read' }]);

    const [, told] = await send('north', 'GET', '/api/notifications');
    expect(told).toMatchObject([{ type: 'store-list-awaited', foodDriveId: 'drive' }]);
    expect(await send('south', 'GET', '/api/notifications')).toEqual([200, []]);

    const [{ id }] = told as [{ id: string }];
    expect((await send('north', 'POST', `/api/notifications/${id}/read`))[0]).toBe(204);
    expect(await remind()).toEqual(DONE);
  });

  it('is not chosen by the request', async () => {
    expect(await validate('south', { centerId: 'north' })).toEqual([
      400,
      { code: 'request-invalid' },
    ]);
    expect(await validations()).toEqual([]);
  });
});

describe('a correction of an answer', () => {
  const change = { participates: false, reason: 'The store changed its mind' };
  const correct = (login: Login, body: unknown = change) =>
    send(login, 'POST', `${DRIVE}/stores/market/correction`, body);

  it('is made by the administrator, and keeps the first answer', async () => {
    await answer('north', 'market');

    expect(await correct('admin')).toEqual(DONE);

    expect(await events()).toEqual([
      { store_id: 'market', type: 'answered', participates: true, by: 'account-2' },
      { store_id: 'market', type: 'corrected', participates: false, by: 'account-1' },
    ]);
  });

  it('is not open to a center', async () => {
    expect((await correct('north'))[0]).toBe(403);
    expect(await events()).toEqual([]);
  });

  it.each([
    ['no reason', { participates: false }],
    ['a text instead of yes or no', { ...change, participates: 'no' }],
    ['one field too many', { ...change, by: 'north' }],
  ])('is refused with %s', async (_, body) => {
    expect(await correct('admin', body)).toEqual([400, { code: 'request-invalid' }]);
    expect(await events()).toEqual([]);
  });
});

describe('a store that another center takes over', () => {
  const reassign = (body: unknown, store = 'market') =>
    send('admin', 'POST', `${DRIVE}/stores/${store}/reassignment`, body);

  it('is answered by its new center, and no longer by the first one', async () => {
    await answer('north', 'market');

    expect(await reassign({ toCenterId: 'south' })).toEqual(DONE);

    expect((await answer('north', 'market', { participates: false }))[0]).toBe(403);
    expect(await answer('south', 'market', { participates: false })).toEqual(DONE);
    expect(await events()).toEqual([
      { store_id: 'market', type: 'answered', participates: true, by: 'account-2' },
      { store_id: 'market', type: 'reassigned', participates: null, by: 'account-1' },
      { store_id: 'market', type: 'answered', participates: false, by: 'account-3' },
    ]);
  });

  it('keeps the answer that its first center validated', async () => {
    await answer('north', 'market');
    await answer('north', 'corner');
    await send('north', 'POST', `${DRIVE}/store-list/validate`);

    await reassign({ toCenterId: 'south' });

    expect(await answer('south', 'market', { participates: false })).toEqual([
      422,
      { code: 'store-answer-closed' },
    ]);
  });

  it('stays attached to its own center in the directory', async () => {
    await reassign({ toCenterId: 'south' });

    expect(
      await test.query("SELECT center_id FROM directory.store WHERE id = 'market'"),
    ).toEqual([{ center_id: 'north' }]);
  });

  it.each([
    ['no center', {}, 400, 'request-invalid'],
    ['one field too many', { toCenterId: 'south', by: 'north' }, 400, 'request-invalid'],
    ['an unknown center', { toCenterId: 'nowhere' }, 404, 'center-not-found'],
  ])('is refused with %s', async (_, body, status, code) => {
    expect(await reassign(body)).toEqual([status, { code }]);
    expect(await events()).toEqual([]);
  });

  it('must exist', async () => {
    expect(await reassign({ toCenterId: 'south' }, 'nowhere')).toEqual([
      404,
      { code: 'store-not-found' },
    ]);
  });

  it('can no longer move after the start', async () => {
    await test.query("UPDATE food_drive.food_drive SET status = 'running'");

    expect(await reassign({ toCenterId: 'south' })).toEqual([
      422,
      { code: 'food-drive-not-in-preparation' },
    ]);
    expect(await events()).toEqual([]);
  });
});

describe('the stores that have not answered', () => {
  const silent = (login: Login) => send(login, 'GET', `${DRIVE}/unanswered-stores`);
  const corner = { id: 'corner', name: 'Corner', address: { street: '2 Main Street', postalCode: '00100', city: 'Lowtown' }, centerId: 'north' };
  const plaza = { id: 'plaza', name: 'Plaza', address: { street: '3 Main Street', postalCode: '00100', city: 'Lowtown' }, centerId: 'south' };

  it('are its own for a center, and all of them for the administrator', async () => {
    await answer('north', 'market', { participates: false });

    expect(await silent('north')).toEqual([200, [corner]]);
    expect(await silent('south')).toEqual([200, [plaza]]);
    expect(await silent('admin')).toEqual([200, [corner, plaza]]);
  });

  it('belong to a food drive that exists', async () => {
    expect(await send('admin', 'GET', '/api/food-drives/other/unanswered-stores')).toEqual([
      404,
      { code: 'food-drive-not-found' },
    ]);
  });
});
