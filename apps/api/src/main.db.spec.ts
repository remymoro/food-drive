import { type ChildProcess, execFileSync, spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { createServer, type AddressInfo } from 'node:net';
import { createTestDatabase, type TestDatabase } from '@food-drive/shared-infrastructure/testing';
import { afterAll, afterEach, beforeAll, expect, it } from 'vitest';

const PUBLIC_ORIGIN = 'https://food-drive.example';
let test: TestDatabase;
let running: ChildProcess | undefined;

/** The built program, as it will run on a server. */
beforeAll(async () => {
  execFileSync('npm', ['run', 'build'], { stdio: 'pipe' });
  test = await createTestDatabase();
});
// Even when a test fails, no program stays behind.
afterEach(() => running?.kill('SIGKILL'));
afterAll(() => test.drop());

async function freePort(): Promise<string> {
  const server = createServer().listen(0, '127.0.0.1');
  await once(server, 'listening');
  const { port } = server.address() as AddressInfo;
  server.close();
  await once(server, 'close');
  return String(port);
}

function start(environment: Record<string, string>): { program: ChildProcess; said: () => string } {
  const program = spawn(process.execPath, ['dist/api/main.js'], { env: environment });
  running = program;
  let output = '';
  for (const stream of [program.stdout, program.stderr]) {
    stream?.on('data', (data) => (output += data));
  }
  return { program, said: () => output };
}

it('refuses to start without its settings', async () => {
  const { program, said } = start({ PUBLIC_ORIGIN });

  const [exitCode] = await once(program, 'exit');

  expect(exitCode).toBe(1);
  expect(said()).toBe('DATABASE_URL must look like postgresql://user:password@host:5432/database.\n');
});

it('refuses to start when the database does not let it in, without showing the password', async () => {
  const wrong = new URL(test.url);
  wrong.password = randomUUID();
  const { program, said } = start({ DATABASE_URL: wrong.toString(), API_PORT: await freePort(), PUBLIC_ORIGIN });

  const [exitCode] = await once(program, 'exit');

  expect(exitCode).toBe(1);
  expect(said()).toBe('The database of DATABASE_URL does not answer, or does not let the API in.\n');
}, 20_000);

it('answers on this machine, then stops when asked', async () => {
  const API_PORT = await freePort();
  const { program, said } = start({ DATABASE_URL: test.url, API_PORT, PUBLIC_ORIGIN });

  await expect.poll(said, { timeout: 10_000 }).toContain(`Listening on 127.0.0.1, port ${API_PORT}\n`);
  const response = await fetch(`http://127.0.0.1:${API_PORT}/api/health`);
  expect([response.status, await response.json()]).toEqual([200, { status: 'ok' }]);

  const signOutFrom = async (origin: string) =>
    (await fetch(`http://127.0.0.1:${API_PORT}/api/session`, { method: 'DELETE', headers: { origin } }))
      .status;
  expect(await signOutFrom(PUBLIC_ORIGIN)).toBe(204);
  expect(await signOutFrom(`http://127.0.0.1:${API_PORT}`)).toBe(403);

  program.kill('SIGTERM');
  // At once: an open connection would keep the program alive for some more time.
  await expect.poll(() => program.exitCode, { timeout: 3_000 }).toBe(0);
  expect(said()).not.toMatch(/error/i);
}, 20_000);

it('believes the proxies that the settings announce', async () => {
  const API_PORT = await freePort();
  const { said } = start({ DATABASE_URL: test.url, API_PORT, PUBLIC_ORIGIN, TRUSTED_PROXY_HOPS: '1' });
  await expect.poll(said, { timeout: 10_000 }).toContain('Listening on');
  const failFrom = async (address: string) => {
    const { status } = await fetch(`http://127.0.0.1:${API_PORT}/api/session`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-forwarded-for': address },
      body: JSON.stringify({ login: 'nobody', password: 'battery staple' }),
    });
    return status;
  };
  for (let time = 0; time < 5; time += 1) {
    await failFrom('198.51.100.1');
  }

  expect(await failFrom('198.51.100.1')).toBe(429);
  expect(await failFrom('198.51.100.2')).toBe(401);
}, 20_000);

it('lets the first accounts be created on the server, then sign in', async () => {
  const create = async (order: string, password: string) => {
    const program = spawn(
      process.execPath,
      ['dist/api/create-account.js', ...order.split(' ')],
      { env: { DATABASE_URL: test.url } },
    );
    running = program;
    let said = '';
    for (const stream of [program.stdout, program.stderr]) {
      stream.on('data', (data) => (said += data));
    }
    program.stdin.end(`${password}\n`);
    const [exitCode] = await once(program, 'close');
    return [exitCode, said];
  };
  const password = randomUUID();

  await test.query("INSERT INTO directory.center (id, name) VALUES ('north', 'North')");

  expect(await create('administrator first', 'too short')).toEqual([
    1,
    'A password has at least 12 characters.\n',
  ]);
  expect(await create('administrator first', password)).toEqual([
    0,
    'The account "first" can sign in.\n',
  ]);
  expect(await create('administrator second', password)).toEqual([
    1,
    'There is already an administrator.\n',
  ]);
  expect(await create('center agen south', password)).toEqual([
    1,
    'There is no center "south".\n',
  ]);
  expect(await create('center agen north', password)).toEqual([
    0,
    'The account "agen" can sign in.\n',
  ]);
  for (const order of ['administrator', 'administrator first north', 'center agen', 'volunteer x']) {
    expect(await create(order, password)).toEqual([1, expect.stringContaining('Usage:')]);
  }

  const API_PORT = await freePort();
  const { said } = start({ DATABASE_URL: test.url, API_PORT, PUBLIC_ORIGIN });
  await expect.poll(said, { timeout: 10_000 }).toContain('Listening on');
  for (const login of ['first', 'agen']) {
    const response = await fetch(`http://127.0.0.1:${API_PORT}/api/session`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ login, password }),
    });
    expect(response.status).toBe(204);
  }
}, 30_000);
