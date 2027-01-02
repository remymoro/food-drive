import { Controller, Get } from '@nestjs/common';
import { CreateAccount } from '@food-drive/identity-application';
import { InMemoryCenters } from '@food-drive/identity-application/testing';
import { Argon2PasswordHasher, PrismaAccountRepository } from '@food-drive/identity-infrastructure';
import { SequentialIds } from '@food-drive/shared-application/testing';
import { createTestDatabase, type TestDatabase } from '@food-drive/shared-infrastructure/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { useRunningApi } from '../testing/running-api.js';
import { CurrentAccount, ForAdministrator, ForCenter, Public, SignedIn } from './access.js';

const password = 'correct horse';
let test: TestDatabase;
const cookies = { nobody: '', center: '', administrator: '' };

@Controller('api/trial')
class TrialController {
  @Public()
  @Get('public')
  everybody(): void {}

  @SignedIn()
  @Get('signed-in')
  everyAccount(): void {}

  @ForCenter()
  @Get('center')
  center(@CurrentAccount() account: unknown): unknown {
    return account;
  }

  @ForAdministrator()
  @Get('administrator')
  administrator(@CurrentAccount() account: unknown): unknown {
    return account;
  }

  @Get('forgotten')
  forgotten(): void {}
}

beforeAll(async () => {
  test = await createTestDatabase();
  const create = new CreateAccount(
    new PrismaAccountRepository(test.database),
    new Argon2PasswordHasher(),
    new SequentialIds('account'),
    new InMemoryCenters(['center-1']),
  );
  await create.execute({ login: 'first', password, role: { kind: 'administrator' } });
  await create.execute({
    login: 'agen',
    password,
    role: { kind: 'center', centerId: 'center-1' },
  });
});
afterAll(() => test.drop());

const { call, routes } = useRunningApi(() => ({
  database: test.database,
  controllers: [TrialController],
}));

async function signIn(login: string): Promise<string> {
  const response = await call('/api/session', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ login, password }),
  });
  return response.headers.getSetCookie()[0]?.split(';')[0] ?? '';
}

describe('a route', () => {
  beforeAll(async () => {
    cookies.center = await signIn('agen');
    cookies.administrator = await signIn('first');
  });
  const statusesOf = async (method: string, path: string) => {
    const statuses: number[] = [];
    for (const cookie of [cookies.nobody, cookies.center, cookies.administrator]) {
      statuses.push((await call(path, { method, headers: { cookie } })).status);
    }
    return statuses;
  };

  it.each([
    // Who asks:      nobody, a center, the administrator
    ['public', [200, 200, 200]],
    ['signed-in', [401, 200, 200]],
    ['center', [401, 200, 403]],
    ['administrator', [401, 403, 200]],
    ['forgotten', [401, 403, 403]],
  ])('marked %s answers %j', async (path, statuses) => {
    expect(await statusesOf('GET', `/api/trial/${path}`)).toEqual(statuses);
  });

  it('knows the role from the session, whatever the request pretends', async () => {
    const response = await call('/api/trial/center?centerId=center-2&role=administrator', {
      headers: { cookie: cookies.center, 'x-role': 'administrator' },
    });

    expect(await response.json()).toEqual({
      accountId: 'account-2',
      login: 'agen',
      role: { kind: 'center', centerId: 'center-1' },
    });
  });

  /** Each new route adds its line: the test fails as long as one is missing. */
  const REAL_ROUTES: Record<string, number[]> = {
    'GET /api/health': [200, 200, 200],
    'GET /api/session': [401, 200, 200],
    'GET /api/product-families': [401, 200, 200],
    'GET /api/centers': [401, 200, 200],
    'GET /api/notifications': [401, 200, 403],
    'GET /api/food-drives': [401, 200, 200],
    // No food drive has the id ":foodDriveId": whoever gets 404 got in.
    'GET /api/food-drives/:foodDriveId/products': [401, 404, 404],
    'GET /api/food-drives/:foodDriveId/products/:code': [401, 404, 404],
    'GET /api/food-drives/:foodDriveId/possible-actions': [401, 404, 404],
    'GET /api/food-drives/:foodDriveId/centers': [401, 404, 404],
    'GET /api/food-drives/:foodDriveId/store-lists': [401, 404, 404],
    'GET /api/food-drives/:foodDriveId/stores': [401, 404, 404],
    'GET /api/food-drives/:foodDriveId/stores/:storeId/weighings': [401, 404, 404],
    'GET /api/food-drives/:foodDriveId/unanswered-stores': [401, 404, 404],
    'GET /api/food-drives/:foodDriveId/pending-centers': [401, 403, 404],
    'GET /api/food-drives/:foodDriveId/products-before-start': [401, 403, 404],
    'POST /api/food-drives/:foodDriveId/start': [401, 403, 404],
    'POST /api/food-drives/:foodDriveId/centers/:centerId/force-completion': [401, 403, 404],
    'POST /api/food-drives/:foodDriveId/approve-closure': [401, 403, 404],
    'POST /api/food-drives/:foodDriveId/centers/:centerId/store-list/validate': [401, 403, 404],
    'POST /api/food-drives/:foodDriveId/centers/:centerId/reminder': [401, 403, 404],
    // An empty body: whoever gets 400 got in.
    'POST /api/food-drives/:foodDriveId/reopen': [401, 403, 400],
    'POST /api/food-drives/:foodDriveId/centers/:centerId/reopen': [401, 403, 400],
    'POST /api/weighings/:weighingId/cancel': [401, 400, 400],
    'PUT /api/food-drives/:foodDriveId/stores/:storeId/weighings/:weighingId': [401, 400, 403],
    'POST /api/food-drives/:foodDriveId/complete': [401, 404, 403],
    'POST /api/food-drives': [401, 403, 400],
    'PUT /api/food-drives/:foodDriveId': [401, 403, 400],
    'PUT /api/food-drives/:foodDriveId/stores/:storeId/participation': [401, 400, 403],
    'POST /api/food-drives/:foodDriveId/store-list/validate': [401, 404, 403],
    'POST /api/food-drives/:foodDriveId/stores/:storeId/correction': [401, 403, 400],
    'POST /api/food-drives/:foodDriveId/stores/:storeId/reassignment': [401, 403, 400],
    'POST /api/food-drives/:foodDriveId/stores/:storeId/addition': [401, 403, 400],
    'POST /api/food-drives/:foodDriveId/stores/:storeId/removal': [401, 403, 400],
    'POST /api/notifications/:notificationId/read': [401, 404, 403],
    'GET /api/directory/centers': [401, 403, 200],
    'POST /api/directory/centers': [401, 403, 400],
    'PUT /api/directory/centers/:centerId': [401, 403, 400],
    'GET /api/directory/stores': [401, 403, 200],
    'POST /api/directory/stores': [401, 403, 400],
    'PUT /api/directory/stores/:storeId': [401, 403, 400],
    // An empty body: whoever asks got in.
    'POST /api/session': [400, 400, 400],
    // Last: it signs out.
    'DELETE /api/session': [204, 204, 204],
  };

  it('has its line in the table of who may do what', () => {
    const real = routes()
      .filter(({ path }) => !path.startsWith('/api/trial/'))
      .map(({ method, path }) => `${method} ${path}`);

    expect(Object.keys(REAL_ROUTES).sort()).toEqual(real.sort());
  });

  it.each(Object.entries(REAL_ROUTES))('%s answers %j', async (route, statuses) => {
    const [method = '', path = ''] = route.split(' ');
    expect(await statusesOf(method, path)).toEqual(statuses);
  });
});
