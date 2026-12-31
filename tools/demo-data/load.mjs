import { readFile } from 'node:fs/promises';
import pg from 'pg';

// Loads the invented data. Refuses a server of another machine.
const url =
  process.env.DATABASE_URL ?? 'postgresql://food_drive:food_drive@localhost:5432/food_drive';
if (!['localhost', '127.0.0.1', '[::1]'].includes(new URL(url).hostname)) {
  throw new Error('The invented data is only for a PostgreSQL server of this machine.');
}
const client = new pg.Client({ connectionString: url });
await client.connect();
try {
  await client.query(await readFile(new URL('demo-data.sql', import.meta.url), 'utf8'));
  console.log('The invented centers, stores and product families are loaded.');
} finally {
  await client.end();
}
