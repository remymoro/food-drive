import { Body, Controller, ForbiddenException, Get, Param, Post } from '@nestjs/common';
import { DomainError } from '@food-drive/shared-domain';
import { describe, expect, it } from 'vitest';
import { Public } from '../access/public.js';
import { useRunningApi } from '../testing/running-api.js';

@Controller('api/trial')
class TrialController {
  @Public()
  @Get('refusal/:code')
  refuse(@Param('code') code: string): never {
    throw new DomainError(code, 'Store "store-1" is managed by center "center-2".');
  }

  @Public()
  @Get('crash')
  crash(): never {
    throw new Error('connection to postgresql://someone:s3cret@database refused');
  }

  @Public()
  @Get('strange-crash')
  crashStrangely(): never {
    throw Object.assign(new Error('Inner'), { status: 404, expose: false });
  }

  @Public()
  @Get('forbidden')
  forbid(): never {
    throw new ForbiddenException('Only for the administrator admin-1');
  }

  @Public()
  @Post('echo')
  echo(@Body() body: unknown): unknown {
    return body;
  }
}

const { call, logged } = useRunningApi(() => ({ controllers: [TrialController] }));
const read = async (response: Response) => [response.status, await response.json()];

describe('an error of the API', () => {
  it.each([
    ['food-drive-not-running', 422],
    ['weighing-not-found', 404],
    ['weighing-of-another-center', 403],
    ['store-managed-by-another-center', 403],
    ['store-not-in-center', 403],
    ['food-drive-busy', 503],
  ])('gives the code %s of the rule that said no, and only it', async (code, status) => {
    expect(await read(await call(`/api/trial/refusal/${code}`))).toEqual([status, { code }]);
    expect(logged).toEqual([]);
  });

  it('says nothing about a crash, except where to look in the log', async () => {
    const [status, body] = await read(await call('/api/trial/crash?name=Dupont'));

    expect([status, body]).toEqual([
      500,
      { code: 'internal-error', errorId: expect.stringMatching(/^[0-9a-f-]{36}$/) },
    ]);
    expect(logged).toHaveLength(1);
    expect(logged[0]).toContain(`${body.errorId} GET /api/trial/crash`);
    expect(logged[0]).toContain('error.filter.spec.ts');
    expect(logged[0]).not.toMatch(/Dupont|s3cret|connection to/);
  });

  it('takes an error that is not meant to be shown for a crash', async () => {
    const [status, body] = await read(await call('/api/trial/strange-crash'));

    expect([status, body.code]).toEqual([500, 'internal-error']);
  });

  it('does not repeat the message of NestJS', async () => {
    expect(await read(await call('/api/trial/forbidden'))).toEqual([403, { code: 'not-allowed' }]);
  });

  it('has the same shape for an unknown address', async () => {
    expect(await read(await call('/api/nowhere'))).toEqual([404, { code: 'not-found' }]);
    expect(await read(await call('/'))).toEqual([404, { code: 'not-found' }]);
    expect(await read(await call('/api/trial/refusal/%E0%A4%A'))).toEqual([
      400,
      { code: 'request-invalid' },
    ]);
  });

  it('has the same shape for a request that is not JSON', async () => {
    const response = await call('/api/trial/echo', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"kilograms": ',
    });

    expect(await read(response)).toEqual([400, { code: 'request-invalid' }]);
    expect(logged).toEqual([]);
  });
});

it('says that it does not work when the database does not answer', async () => {
  expect(await read(await call('/api/health'))).toEqual([503, { code: 'service-unavailable' }]);
});
