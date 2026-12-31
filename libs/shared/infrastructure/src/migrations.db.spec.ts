import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestDatabase, type TestDatabase } from './testing/index.js';

describe('the migrations', () => {
  let test: TestDatabase;
  beforeAll(async () => {
    test = await createTestDatabase();
  });
  afterAll(() => test.drop());

  it('give the food drive context its own schema', async () => {
    expect(
      await test.query(`SELECT schema_name FROM information_schema.schemata
        WHERE schema_name = 'food_drive'`),
    ).toEqual([{ schema_name: 'food_drive' }]);
  });

  it('can be used by the application', async () => {
    expect(await test.database.$queryRaw`SELECT 1 AS one`).toEqual([{ one: 1 }]);
  });
});

describe('a test database', () => {
  it('is refused on another machine', async () => {
    await expect(
      createTestDatabase('postgresql://someone:secret@database.example.com/production'),
    ).rejects.toThrow('runs on this machine');
  });

  it('is removed at the end', async () => {
    const { url, drop } = await createTestDatabase();
    const name = new URL(url).pathname.slice(1);
    await drop();

    const other = await createTestDatabase();
    const left = await other.query(`SELECT datname FROM pg_database WHERE datname = '${name}'`);
    await other.drop();

    expect(left).toEqual([]);
  });
});
