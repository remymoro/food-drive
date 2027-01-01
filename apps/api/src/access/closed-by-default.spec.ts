import { Body, Controller, Get, Post } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { useRunningApi } from '../testing/running-api.js';
import { Public } from './access.js';

let reached: string[] = [];

@Controller('api/trial')
class TrialController {
  @Get('forgotten')
  forgotten(): void {
    reached.push('forgotten');
  }

  @Post('forgotten')
  change(@Body() body: unknown): void {
    reached.push(String(body));
  }

  @Public()
  @Get('public')
  open(): { open: true } {
    return { open: true };
  }
}

const { call, routes } = useRunningApi(() => ({ controllers: [TrialController] }));

describe('a route', () => {
  it.each(['GET', 'POST', 'HEAD'])('is closed when nobody opened it: %s', async (method) => {
    reached = [];

    const response = await call('/api/trial/forgotten', { method });

    expect(response.status).toBe(401);
    expect(await response.text()).toBe(method === 'HEAD' ? '' : '{"code":"not-signed-in"}');
    expect(reached).toEqual([]);
  });

  it('answers everybody once it is marked public', async () => {
    const response = await call('/api/trial/public');

    expect([response.status, await response.json()]).toEqual([200, { open: true }]);
  });
});

it('has three real public routes: the health of the API, signing in and signing out', async () => {
  const real = routes().filter(({ path }) => !path.startsWith('/api/trial/'));
  const open: string[] = [];
  for (const { method, path } of real) {
    const { status } = await call(path, { method });
    if (status !== 401) {
      open.push(`${method} ${path}`);
    }
  }

  expect(routes().length).toBeGreaterThan(real.length);
  expect(open).toEqual(['GET /api/health', 'POST /api/session', 'DELETE /api/session']);
});
