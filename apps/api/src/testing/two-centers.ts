import { CreateAccount } from '@food-drive/identity-application';
import { InMemoryCenters } from '@food-drive/identity-application/testing';
import { Argon2PasswordHasher, PrismaAccountRepository } from '@food-drive/identity-infrastructure';
import { SequentialIds } from '@food-drive/shared-application/testing';
import { createTestDatabase, type TestDatabase } from '@food-drive/shared-infrastructure/testing';
import { afterAll, beforeAll } from 'vitest';
import { useRunningApi } from './running-api.js';

const password = 'correct horse';
const AT = "'2027-02-06T10:00:00Z'";
/** The id of what each center was told. */
export const NOTIFICATION_OF = { north: 9001, south: 9002 };
type Login = 'admin' | 'north' | 'south';

/**
 * The API on a running food drive, "drive", which ends in two days whatever the day of the
 * test. The centers north and south have one store and one weighing of 5 kg each. What
 * belongs to one has its name in it, so a leak is easy to see.
 */
export function useTwoCenters() {
  const context = {} as { test: TestDatabase };
  const cookies = new Map<Login, string>();

  beforeAll(async () => {
    context.test = await createTestDatabase();
    const { test } = context;
    await test.query(`
      INSERT INTO directory.center VALUES ('north', 'North'), ('south', 'South');
      INSERT INTO directory.store (id, name, center_id, street, postal_code, city) VALUES
        ('store-north', 'Store north', 'north', '1 Main Street', '00100', 'Lowtown'),
        ('store-south', 'Store south', 'south', '2 Main Street', '00100', 'Lowtown'),
        ('silent-north', 'Silent north', 'north', '3 Main Street', '00100', 'Lowtown');
      INSERT INTO directory.product_family VALUES ('starches', 'Starches');
      INSERT INTO directory.product (id, code, name, product_family_id)
        VALUES ('rice', 'D000214', 'Long rice', 'starches');
      INSERT INTO food_drive.food_drive
        (id, name, year, start_day, end_day, status, closure_requested)
        VALUES ('drive', 'Drive', 2027, current_date - 2, current_date + 2, 'running', false);
      INSERT INTO food_drive.food_drive_catalog VALUES ('drive', ${AT});
      INSERT INTO food_drive.catalog_product (food_drive_id, product_id, code, product_family_id)
        VALUES ('drive', 'rice', 'D000214', 'starches');`);
    for (const center of ['north', 'south'] as const) {
      await test.query(`
        INSERT INTO food_drive.notification (id, center_id, food_drive_id, type, at)
          VALUES (${NOTIFICATION_OF[center]}, '${center}', 'drive', 'food_drive_started', ${AT});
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
        INSERT INTO food_drive.weighing_line
          (weighing_id, position, product_id, product_code, product_family_id, kilograms)
          VALUES ('weighing-${center}', 0, 'rice', 'D000214', 'starches', 5);`);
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
  afterAll(() => context.test.drop());

  const { call, routes } = useRunningApi(() => ({ database: context.test.database }));

  async function cookieOf(login: Login): Promise<string> {
    const known = cookies.get(login);
    if (known !== undefined) {
      return known;
    }
    const response = await call('/api/session', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ login, password }),
    });
    const cookie = response.headers.getSetCookie()[0]?.split(';')[0] ?? '';
    cookies.set(login, cookie);
    return cookie;
  }

  return {
    context,
    routes,
    /** Sends a request as somebody. @returns the status, and the text of the answer */
    async send(
      login: Login,
      method: string,
      path: string,
      body?: unknown,
    ): Promise<[number, string]> {
      const cookie = await cookieOf(login);
      const response = await call(path, {
        method,
        headers: { cookie, ...(body !== undefined && { 'content-type': 'application/json' }) },
        ...(body !== undefined && { body: JSON.stringify(body) }),
      });
      return [response.status, await response.text()];
    },
  };
}
