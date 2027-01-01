import { playWholeFoodDrive } from '@food-drive/food-drive-application/testing';
import { type Database, openDatabase } from '@food-drive/shared-infrastructure';
import { createTestDatabase, type TestDatabase } from '@food-drive/shared-infrastructure/testing';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { serverOn } from './testing/two-servers.js';

let test: TestDatabase;
let connection: Database | undefined;

beforeAll(async () => {
  test = await createTestDatabase();
  await test.query(`
    INSERT INTO directory.center (id, name) VALUES
      ('north', 'North'), ('south', 'South'), ('east', 'East');
    INSERT INTO directory.store (id, name, center_id, street, postal_code, city) VALUES
      ('market', 'Market', 'north', '1 Main Street', '00100', 'Lowtown'),
      ('corner', 'Corner', 'north', '2 Main Street', '00100', 'Lowtown'),
      ('plaza', 'Plaza', 'south', '3 Main Street', '00100', 'Lowtown'),
      ('shop', 'Shop', 'east', '4 Main Street', '00100', 'Lowtown');
    INSERT INTO directory.product_family (id, name) VALUES ('canned', 'Canned');
    INSERT INTO directory.product (id, code, name, product_family_id)
      VALUES ('beans', 'B1', 'Beans', 'canned');`);
});
afterAll(async () => {
  await connection?.$disconnect();
  await test.drop();
});

it('runs the same whole food drive in PostgreSQL, across restarts', async () => {
  let now = '';

  await playWholeFoodDrive({
    expect,
    // Nothing is shared with the server that stops, except the database.
    open: async (instant) => {
      now = instant;
      await connection?.$disconnect();
      connection = openDatabase(test.url);
      return serverOn(connection, { now: () => new Date(now) });
    },
    at: (instant) => {
      now = instant;
    },
    changeBeans: async () => {
      await test.query(`
        INSERT INTO directory.product_family (id, name) VALUES ('vegetables', 'Vegetables');
        UPDATE directory.product SET code = 'B2', product_family_id = 'vegetables'`);
    },
    notifiedCenters: async () => {
      const rows = await test.query<{ center_id: string }>(
        'SELECT center_id FROM food_drive.notification',
      );
      return rows.map(({ center_id }) => center_id);
    },
  });
}, 20_000);
