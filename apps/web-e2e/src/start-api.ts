import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { CreateAccount } from '@food-drive/identity-application';
import {
  Argon2PasswordHasher,
  PrismaAccountRepository,
  PrismaCenters,
} from '@food-drive/identity-infrastructure';
import { RandomIds } from '@food-drive/shared-infrastructure';
import { createTestDatabase, type TestDatabase } from '@food-drive/shared-infrastructure/testing';
import { NORTH, OFFICE, PASSWORD } from './accounts.js';
import { API_PORT, WEB_ORIGIN } from './addresses.js';

const DEMO_DATA = new URL('../../../tools/demo-data/demo-data.sql', import.meta.url);

/** Starts the built API on a new database, and gives back what stops both. */
export default async function startApi(): Promise<() => Promise<void>> {
  const test = await createTestDatabase();
  const api = spawn(process.execPath, ['--enable-source-maps', 'dist/api/main.js'], {
    env: {
      DATABASE_URL: test.url,
      API_PORT: String(API_PORT),
      PUBLIC_ORIGIN: WEB_ORIGIN,
    },
    stdio: ['ignore', 'ignore', 'inherit'],
  });
  const stop = async () => {
    if (api.exitCode === null) {
      api.kill();
      await once(api, 'exit');
    }
    await test.drop();
  };
  try {
    await fill(test);
    await waitForApi();
    return stop;
  } catch (error) {
    await stop();
    throw error;
  }
}

async function fill({ database, query }: TestDatabase): Promise<void> {
  await query(await readFile(DEMO_DATA, 'utf8'));
  const create = new CreateAccount(
    new PrismaAccountRepository(database),
    new Argon2PasswordHasher(),
    new RandomIds(),
    new PrismaCenters(database),
  );
  await create.execute({ login: OFFICE, password: PASSWORD, role: { kind: 'administrator' } });
  await create.execute({
    login: NORTH,
    password: PASSWORD,
    role: { kind: 'center', centerId: 'demo-north' },
  });
}

async function waitForApi(): Promise<void> {
  const deadline = Date.now() + 20_000;
  while (Date.now() < deadline) {
    const answer = await fetch(`http://127.0.0.1:${API_PORT}/api/health`).catch(() => undefined);
    if (answer?.ok) {
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error('The API did not start.');
}
