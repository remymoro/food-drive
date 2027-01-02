import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { NOTIFICATION_OF, useTwoCenters } from '../testing/two-centers.js';

const { context, routes, send } = useTwoCenters();

/**
 * What each route answers when south asks for what belongs to north. A new route must add
 * its line: the last test fails as long as one is missing.
 */
const FOR_ANOTHER_CENTER: Record<string, number> = {
  '/api/health': 200,
  '/api/session': 200,
  '/api/product-families': 200,
  '/api/centers': 200,
  '/api/notifications': 200,
  '/api/food-drives': 200,
  '/api/directory/centers': 403,
  '/api/directory/stores': 403,
  '/api/food-drives/:foodDriveId/products': 200,
  '/api/food-drives/:foodDriveId/products/:code': 404,
  '/api/food-drives/:foodDriveId/possible-actions': 200,
  '/api/food-drives/:foodDriveId/centers': 200,
  '/api/food-drives/:foodDriveId/store-lists': 200,
  '/api/food-drives/:foodDriveId/stores': 200,
  '/api/food-drives/:foodDriveId/stores/:storeId/weighings': 404,
  '/api/food-drives/:foodDriveId/pending-centers': 403,
  '/api/food-drives/:foodDriveId/products-before-start': 403,
  '/api/food-drives/:foodDriveId/unanswered-stores': 200,
};
const DETAILS = {
  name: 'Mine',
  street: '1 Main Street',
  postalCode: '00100',
  city: 'Lowtown',
  phone: '',
  email: '',
};
const ofNorth = (route: string) =>
  route
    .replace(':foodDriveId', 'drive')
    .replace(':centerId', 'north')
    .replace(':storeId', 'store-north')
    .replace(':weighingId', 'weighing-north')
    .replace(':notificationId', String(NOTIFICATION_OF.north));

describe('a center that asks for what belongs to another one', () => {
  it.each(Object.entries(FOR_ANOTHER_CENTER))('learns nothing from %s', async (route, status) => {
    const [answered, body] = await send('south', 'GET', `${ofNorth(route)}?centerId=north`);

    expect(answered).toBe(status);
    expect(body).not.toMatch(/north/i);
  });

  // The routes of the administrator alone have no center as owner, and neither do the products.
  const owned = Object.entries(FOR_ANOTHER_CENTER)
    .filter(([route, status]) => route.includes(':foodDriveId') && status !== 403)
    .filter(([route]) => !route.includes('/products'))
    .map(([route]) => route);

  it.each(owned)(
    'would have learned something as its owner or as the administrator: %s',
    async (route) => {
      for (const login of ['north', 'admin'] as const) {
        const [status, body] = await send(login, 'GET', ofNorth(route));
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

/** What each route that changes something answers to south, when it aims at north. */
const CHANGING_ANOTHER_CENTER: Record<string, { body?: unknown; status?: number; answer: string }> = {
  'POST /api/directory/centers': { answer: 'not-allowed', body: DETAILS },
  'PUT /api/directory/centers/:centerId': { answer: 'not-allowed', body: DETAILS },
  'POST /api/directory/stores': {
    answer: 'not-allowed',
    body: { ...DETAILS, centerId: 'north' },
  },
  'PUT /api/directory/stores/:storeId': { answer: 'not-allowed', body: DETAILS },
  'POST /api/food-drives': {
    body: { name: 'Mine', startDay: '2099-02-05', endDay: '2099-03-15' },
    answer: 'not-allowed',
  },
  'PUT /api/food-drives/:foodDriveId': {
    body: { name: 'Mine', startDay: '2099-02-05', endDay: '2099-03-15' },
    answer: 'not-allowed',
  },
  'POST /api/food-drives/:foodDriveId/start': { answer: 'not-allowed' },
  'POST /api/food-drives/:foodDriveId/centers/:centerId/force-completion': {
    answer: 'not-allowed',
  },
  'POST /api/food-drives/:foodDriveId/approve-closure': { answer: 'not-allowed' },
  'POST /api/food-drives/:foodDriveId/centers/:centerId/store-list/validate': {
    answer: 'not-allowed',
  },
  'POST /api/food-drives/:foodDriveId/centers/:centerId/reminder': { answer: 'not-allowed' },
  'POST /api/food-drives/:foodDriveId/reopen': {
    body: { reason: 'Forgotten parcels' },
    answer: 'not-allowed',
  },
  'POST /api/food-drives/:foodDriveId/centers/:centerId/reopen': {
    body: { reason: 'Forgotten parcels' },
    answer: 'not-allowed',
  },
  'PUT /api/food-drives/:foodDriveId/stores/:storeId/weighings/:weighingId': {
    body: { lines: [{ productId: 'rice', kilograms: 1 }] },
    answer: 'store-managed-by-another-center',
  },
  'POST /api/weighings/:weighingId/cancel': {
    body: { reason: 'Not mine' },
    answer: 'weighing-of-another-center',
  },
  'POST /api/notifications/:notificationId/read': { status: 404, answer: 'notification-not-found' },
  // It always acts on the center of the session: nobody can name another one.
  'POST /api/food-drives/:foodDriveId/complete': {
    body: { centerId: 'north' },
    status: 400,
    answer: 'request-invalid',
  },
  // The drive of this test runs: who may answer for a store is tried in store-answers.
  'PUT /api/food-drives/:foodDriveId/stores/:storeId/participation': {
    body: { participates: false },
    status: 422,
    answer: 'food-drive-not-in-preparation',
  },
  // It always validates the list of the session.
  'POST /api/food-drives/:foodDriveId/store-list/validate': {
    body: { centerId: 'north' },
    status: 400,
    answer: 'request-invalid',
  },
  'POST /api/food-drives/:foodDriveId/stores/:storeId/correction': {
    body: { participates: false, reason: 'Not mine' },
    answer: 'not-allowed',
  },
  'POST /api/food-drives/:foodDriveId/stores/:storeId/reassignment': {
    body: { toCenterId: 'south' },
    answer: 'not-allowed',
  },
  'POST /api/food-drives/:foodDriveId/stores/:storeId/addition': {
    body: { reason: 'Forgotten' },
    answer: 'not-allowed',
  },
  'POST /api/food-drives/:foodDriveId/stores/:storeId/removal': {
    body: { reason: 'Closed' },
    answer: 'not-allowed',
  },
};

/** A new weighing needs a new id. */
const target = (path: string) =>
  ofNorth(path.replace('weighings/:weighingId', (found) =>
    path.endsWith('/cancel') ? found : `weighings/${randomUUID()}`,
  ));

describe('a center that acts on what belongs to another one', () => {
  const everything = async () => {
    const { test } = context;
    const tables = await test.query<{ name: string }>(
      `SELECT table_name AS name FROM information_schema.tables WHERE table_schema = 'food_drive'`,
    );
    const rows = tables.map(({ name }) =>
      test.query(`SELECT * FROM food_drive.${name} AS line ORDER BY line::text`),
    );
    return Promise.all(rows);
  };

  it.each(Object.entries(CHANGING_ANOTHER_CENTER))(
    'changes nothing with %s',
    async (route, { body, status: expected = 403, answer }) => {
      const before = await everything();
      const [method = '', path = ''] = route.split(' ');

      const [status, text] = await send('south', method, target(path), body);

      expect([status, JSON.parse(text)]).toEqual([expected, { code: answer }]);
      expect(await everything()).toEqual(before);
    },
  );

  it('is tried on every route that changes something', () => {
    const changing = routes()
      .filter(({ method, path }) => method !== 'GET' && path !== '/api/session')
      .map(({ method, path }) => `${method} ${path}`);

    expect(Object.keys(CHANGING_ANOTHER_CENTER).sort()).toEqual(changing.sort());
  });
});
