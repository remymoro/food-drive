import { randomUUID } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { Client } from 'pg';
import { type Database, openDatabase } from '../database.js';

const MIGRATIONS = new URL('../../prisma/migrations/', import.meta.url);
const LOCAL = 'postgresql://food_drive:food_drive@localhost:5432/food_drive';
const THIS_MACHINE = ['localhost', '127.0.0.1', '[::1]'];

export interface TestDatabase {
  url: string;
  database: Database;
  /** Runs plain SQL, to look at what is really stored. */
  query: <Row extends object>(sql: string) => Promise<Row[]>;
  drop: () => Promise<void>;
}

/**
 * A new empty database with every migration applied. Tests only run on a server
 * of this machine, in a database that they create: they never touch another one.
 */
export async function createTestDatabase(
  server = process.env.DATABASE_URL ?? LOCAL,
): Promise<TestDatabase> {
  const address = new URL(server);
  if (!THIS_MACHINE.includes(address.hostname)) {
    throw new Error('Tests only use a PostgreSQL server that runs on this machine.');
  }
  const name = `test_${randomUUID().replaceAll('-', '')}`;
  await run(server, `CREATE DATABASE "${name}"`);
  address.pathname = name;
  const url = address.toString();
  for (const sql of migrations()) {
    await run(url, sql);
  }
  const database = openDatabase(url);
  return {
    url,
    database,
    query: (sql) => run(url, sql),
    drop: async () => {
      await database.$disconnect();
      await run(server, `DROP DATABASE "${name}" WITH (FORCE)`);
    },
  };
}

function migrations(): string[] {
  return readdirSync(MIGRATIONS, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort()
    .map((folder) => readFileSync(new URL(`${folder}/migration.sql`, MIGRATIONS), 'utf8'));
}

async function run<Row extends object>(url: string, sql: string): Promise<Row[]> {
  const client = new Client({ connectionString: url });
  await client.connect();
  try {
    return (await client.query<Row>(sql)).rows;
  } finally {
    await client.end();
  }
}
