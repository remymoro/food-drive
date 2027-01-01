import { Controller, Delete, Get, Post } from '@nestjs/common';
import { beforeEach, describe, expect, it } from 'vitest';
import { Public } from './access/access.js';
import { useRunningApi } from './testing/running-api.js';

let reached = false;

@Controller('api/trial')
class TrialController {
  @Public()
  @Get()
  read(): void {
    reached = true;
  }

  @Public()
  @Post()
  change(): void {
    reached = true;
  }

  @Public()
  @Delete()
  remove(): void {
    reached = true;
  }
}

const { call } = useRunningApi(() => ({ controllers: [TrialController] }));
const send = async (method: string, headers: Record<string, string>) => {
  const response = await call('/api/trial', { method, headers });
  return response.status;
};
beforeEach(() => {
  reached = false;
});

describe.each(['POST', 'DELETE'])('a %s that changes something', (method) => {
  it.each([
    ['another site', { 'sec-fetch-site': 'cross-site' }],
    ['a neighbour under the same domain', { 'sec-fetch-site': 'same-site' }],
    ['another site, in an old browser', { origin: 'https://elsewhere.example' }],
    ['a page that hides where it is', { origin: 'null' }],
    [
      'another site that pretends with its origin',
      { 'sec-fetch-site': 'cross-site', origin: 'http://127.0.0.1' },
    ],
  ])('is refused from %s', async (_, headers) => {
    expect(await send(method, headers)).toBe(403);
    expect(reached).toBe(false);
  });

  it.each([
    ['our own pages', { 'sec-fetch-site': 'same-origin' }],
    ['the person alone, without any page', { 'sec-fetch-site': 'none' }],
    ['a tool that is not a browser', {}],
  ])('is accepted from %s', async (_, headers) => {
    expect(await send(method, headers)).toBeLessThan(300);
    expect(reached).toBe(true);
  });
});

it('is accepted from our own pages in an old browser', async () => {
  const response = await call('/api/trial');
  const { origin } = new URL(response.url);
  reached = false;

  expect(await send('POST', { origin })).toBe(201);
  expect(reached).toBe(true);
});

it('lets every site ask to read: the cookie stays behind and the answer is hidden', async () => {
  expect(await send('GET', { 'sec-fetch-site': 'cross-site' })).toBe(200);
});

it('protects signing in and out too', async () => {
  for (const method of ['POST', 'DELETE']) {
    const response = await call('/api/session', {
      method,
      headers: { 'sec-fetch-site': 'cross-site' },
    });
    expect([response.status, await response.json()]).toEqual([403, { code: 'not-allowed' }]);
  }
});
