import { Body, Controller, Post } from '@nestjs/common';
import { beforeEach, describe, expect, it } from 'vitest';
import { Public } from './access/access.js';
import { useRunningApi } from './testing/running-api.js';

let reached = false;

@Controller('api/trial')
class TrialController {
  @Public()
  @Post('echo')
  echo(@Body() body: unknown): { received: unknown } {
    reached = true;
    return { received: body ?? null };
  }
}

const { call, logged } = useRunningApi(() => ({ controllers: [TrialController] }));
const send = (body: string, type = 'application/json') =>
  call('/api/trial/echo', { method: 'POST', headers: { 'content-type': type }, body });
/** A JSON text of exactly this many bytes. */
const jsonOf = (bytes: number) => `"${'x'.repeat(bytes - 2)}"`;
const wrapped = (bytes: number) => `[${jsonOf(bytes - 2)}]`;

describe('a request', () => {
  beforeEach(() => {
    reached = false;
  });

  it('is read up to 50 kB', async () => {
    expect((await send(wrapped(50 * 1024))).status).toBe(201);
  });

  it('is refused above, without a line in the log', async () => {
    const response = await send(wrapped(50 * 1024 + 1));

    expect([response.status, await response.json()]).toEqual([413, { code: 'request-too-large' }]);
    expect(logged).toEqual([]);
  });

  it.each(['application/x-www-form-urlencoded', 'text/plain', 'multipart/form-data', ''])(
    'is refused when its body is not JSON: %j',
    async (type) => {
      const response = await send('a=1', type);

      expect([response.status, await response.json()]).toEqual([
        415,
        { code: 'content-type-unsupported' },
      ]);
      expect(reached).toBe(false);
    },
  );

  it('is JSON whatever its charset, and needs no type without a body', async () => {
    expect((await send('{}', 'application/json; charset=utf-8')).status).toBe(201);
    expect((await call('/api/trial/echo', { method: 'POST' })).status).toBe(201);
  });

  it.each(['application/json', 'text/plain'])(
    'is refused for its size first, whatever its type: %s',
    async (type) => {
      expect((await send(wrapped(50 * 1024 + 1), type)).status).toBe(413);
      expect(reached).toBe(false);
    },
  );

  it.each([
    ['application/json', 413],
    ['text/plain', 415],
  ])('cannot hide its size by sending it in pieces: %s', async (type, status) => {
    const piece = new TextEncoder().encode(' '.repeat(10 * 1024));
    let left = 8;
    const body = new ReadableStream({
      pull(controller) {
        left -= 1;
        return left < 0 ? controller.close() : controller.enqueue(piece);
      },
    });

    const response = await call('/api/trial/echo', {
      method: 'POST',
      headers: { 'content-type': type },
      body,
      duplex: 'half',
    } as RequestInit);

    expect(response.status).toBe(status);
    expect(reached).toBe(false);
  });
});

describe('every answer', () => {
  const EXPECTED = {
    'cache-control': 'no-store',
    'content-security-policy': "default-src 'none'; frame-ancestors 'none'",
    'cross-origin-resource-policy': 'same-origin',
    'referrer-policy': 'no-referrer',
    'strict-transport-security': 'max-age=31536000',
    'x-content-type-options': 'nosniff',
  };

  it.each([
    ['a success', 201, () => send('{}')],
    ['a refusal before any controller', 413, () => send(wrapped(60_000))],
    ['an unknown address', 404, () => call('/nowhere')],
  ])('carries the security headers: %s', async (_, status, ask) => {
    const response = await ask();

    expect(response.status).toBe(status);
    expect(Object.fromEntries(response.headers)).toMatchObject(EXPECTED);
  });

  it('does not say what the API is made with, nor open it to other sites', async () => {
    const response = await call('/nowhere', { headers: { origin: 'https://elsewhere.example' } });

    expect(response.headers.get('x-powered-by')).toBeNull();
    expect(response.headers.get('access-control-allow-origin')).toBeNull();
  });
});
