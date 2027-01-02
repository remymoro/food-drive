import { CreateAccount } from '@food-drive/identity-application';
import { InMemoryCenters } from '@food-drive/identity-application/testing';
import { Argon2PasswordHasher, PrismaAccountRepository } from '@food-drive/identity-infrastructure';
import { SequentialIds } from '@food-drive/shared-application/testing';
import { createTestDatabase, type TestDatabase } from '@food-drive/shared-infrastructure/testing';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { useRunningApi } from '../testing/running-api.js';

const password = 'correct horse';
const details = {
  name: 'Centre Nord',
  street: '3 place de la Halle',
  postalCode: '00100',
  city: 'Ville-Basse',
  phone: '01 23 45 67 89',
  email: 'north@example.org',
};
const address = { street: '3 place de la Halle', postalCode: '00100', city: 'Ville-Basse' };
const centers = '/api/directory/centers';
const stores = '/api/directory/stores';
let test: TestDatabase;
let cookie = '';

beforeAll(async () => {
  test = await createTestDatabase();
  const create = new CreateAccount(
    new PrismaAccountRepository(test.database),
    new Argon2PasswordHasher(),
    new SequentialIds('account'),
    new InMemoryCenters([]),
  );
  await create.execute({ login: 'admin', password, role: { kind: 'administrator' } });
});
afterAll(() => test.drop());

const { call } = useRunningApi(() => ({ database: test.database }));
beforeEach(async () => {
  await test.query('DELETE FROM directory.store; DELETE FROM directory.center');
  const signedIn = await call('/api/session', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ login: 'admin', password }),
  });
  cookie = signedIn.headers.getSetCookie()[0]?.split(';')[0] ?? '';
});

async function send(method: string, path: string, body?: unknown) {
  const response = await call(path, {
    method,
    headers: { 'content-type': 'application/json', cookie },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  return [response.status, text === '' ? undefined : JSON.parse(text)] as const;
}
const created = async (path: string, body: unknown) =>
  ((await send('POST', path, body))[1] as { id: string }).id;

describe('the administrator, with the centers', () => {
  it('creates one, changes it, and reads it', async () => {
    const [status, body] = await send('POST', centers, details);
    const { id } = body as { id: string };
    expect([status, body]).toEqual([201, { id: expect.any(String) }]);

    const change = { ...details, name: 'Centre du Nord', phone: '' };
    expect(await send('PUT', `${centers}/${id}`, change)).toEqual([204, undefined]);

    expect(await send('GET', centers)).toEqual([
      200,
      [{ id, name: 'Centre du Nord', address, email: 'north@example.org' }],
    ]);
    // The food drive knows it at once.
    expect(await send('GET', '/api/centers')).toEqual([200, [{ id, name: 'Centre du Nord' }]]);
  });

  it('is refused a duplicate, and an unknown center', async () => {
    await created(centers, details);

    expect(await send('POST', centers, details)).toEqual([422, { code: 'center-duplicate' }]);
    expect(await send('PUT', `${centers}/unknown`, details)).toEqual([
      404,
      { code: 'center-not-found' },
    ]);
  });

  it.each([
    ['a missing phone', { phone: undefined }],
    ['a field too many', { status: 'archived' }],
    ['a number', { postalCode: 100 }],
  ])('is refused %s, rather than losing something', async (_, change) => {
    const id = await created(centers, details);

    expect(await send('PUT', `${centers}/${id}`, { ...details, ...change })).toEqual([
      400,
      { code: 'request-invalid' },
    ]);
  });
});

describe('the administrator, with the stores', () => {
  const market = { ...details, name: 'Marché' };

  it('creates one for a center, corrects it, and reads it', async () => {
    const centerId = await created(centers, details);
    const [status, body] = await send('POST', stores, { ...market, centerId });
    const { id } = body as { id: string };
    expect([status, body]).toEqual([201, { id: expect.any(String) }]);

    const change = { ...market, name: 'Marché du Four', email: '' };
    expect(await send('PUT', `${stores}/${id}`, change)).toEqual([204, undefined]);

    expect(await send('GET', stores)).toEqual([
      200,
      [{ id, centerId, name: 'Marché du Four', address, phone: '01 23 45 67 89' }],
    ]);
  });

  it('cannot move a store by correcting it', async () => {
    const centerId = await created(centers, details);
    const id = await created(stores, { ...market, centerId });

    expect(await send('PUT', `${stores}/${id}`, { ...market, centerId })).toEqual([
      400,
      { code: 'request-invalid' },
    ]);
  });

  it.each([
    ['without a center', market, 400, 'request-invalid'],
    ['of an unknown center', { ...market, centerId: 'unknown' }, 404, 'center-not-found'],
    ['that is nothing', undefined, 400, 'request-invalid'],
  ])('is refused a store %s', async (_, body, status, code) => {
    expect(await send('POST', stores, body)).toEqual([status, { code }]);
  });

  it('is refused a store that is already there', async () => {
    const centerId = await created(centers, details);
    await created(stores, { ...market, centerId });

    expect(await send('POST', stores, { ...market, centerId })).toEqual([
      422,
      { code: 'store-duplicate' },
    ]);
  });

  it('is refused the correction of an unknown store', async () => {
    expect(await send('PUT', `${stores}/unknown`, market)).toEqual([
      404,
      { code: 'store-not-found' },
    ]);
  });
});
