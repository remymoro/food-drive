import { Body, Controller, Post } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { Public } from './access/public.js';
import { useRunningApi } from './testing/running-api.js';

@Controller('api/trial')
class TrialController {
  @Public()
  @Post('echo')
  echo(@Body() body: unknown): { received: unknown } {
    return { received: body ?? null };
  }
}

const { call, logged } = useRunningApi({ controllers: [TrialController] });
const send = (body: string, type = 'application/json') =>
  call('/api/trial/echo', { method: 'POST', headers: { 'content-type': type }, body });
/** A JSON text of exactly this many bytes. */
const jsonOf = (bytes: number) => `"${'x'.repeat(bytes - 2)}"`;
const wrapped = (bytes: number) => `[${jsonOf(bytes - 2)}]`;

describe('a request', () => {
  it('is read up to 50 kB', async () => {
    expect((await send(wrapped(50 * 1024))).status).toBe(201);
  });

  it('is refused above, without a line in the log', async () => {
    const response = await send(wrapped(50 * 1024 + 1));

    expect([response.status, await response.json()]).toEqual([413, { code: 'request-too-large' }]);
    expect(logged).toEqual([]);
  });

  it.each(['application/x-www-form-urlencoded', 'text/plain'])(
    'is only read as JSON, never as %s',
    async (type) => {
      expect(await (await send('a=1', type)).json()).toEqual({ received: null });
    },
  );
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
