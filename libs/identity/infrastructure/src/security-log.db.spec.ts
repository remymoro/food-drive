import { createTestDatabase, type TestDatabase } from '@food-drive/shared-infrastructure/testing';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { PrismaSecurityLog } from './index.js';

let test: TestDatabase;
beforeAll(async () => {
  test = await createTestDatabase();
});
afterAll(() => test.drop());

it('keeps the security events, until they are too old', async () => {
  const log = new PrismaSecurityLog(test.database);
  const address = '192.0.2.1';
  const [first, second] = [new Date('2027-02-06T10:00:00Z'), new Date('2027-02-07T10:00:00Z')];
  await log.add({ type: 'sign-in-refused', at: first, address });
  await log.add({
    type: 'administrator-acted',
    at: second,
    address,
    accountId: 'account-1',
    action: 'POST /api/food-drives',
  });

  await log.removeBefore(second);

  expect(
    await test.query('SELECT type, at, address, account_id, action FROM identity.security_event'),
  ).toEqual([
    {
      type: 'administrator_acted',
      at: second,
      address,
      account_id: 'account-1',
      action: 'POST /api/food-drives',
    },
  ]);
});
