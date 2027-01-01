import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { CurrentSession } from './current-session.js';

const OFFICE = { accountId: 'account-2', login: 'office', role: 'administrator' };
let session: CurrentSession;
let api: HttpTestingController;

beforeEach(() => {
  TestBed.configureTestingModule({
    providers: [provideHttpClient(), provideHttpClientTesting()],
  });
  session = TestBed.inject(CurrentSession);
  api = TestBed.inject(HttpTestingController);
});
const answer = (body: object | null, status = 200) =>
  api.expectOne('/api/session').flush(body, { status, statusText: 'x' });

describe('the session when the page opens', () => {
  it('is the one that the browser already has, and is only asked once', async () => {
    const reading = session.read();
    answer(OFFICE);

    expect(await reading).toEqual(OFFICE);
    expect(await session.read()).toEqual(OFFICE);
    expect(session.account()).toEqual(OFFICE);
    api.verify();
  });

  it('may not exist', async () => {
    const reading = session.read();
    answer({ code: 'not-signed-in' }, 401);

    expect(await reading).toBeUndefined();
  });

  it('is read again after a sign-in', async () => {
    const reading = session.read();
    answer({ code: 'not-signed-in' }, 401);
    await reading;

    const signingIn = session.signIn('office', 'correct horse');
    answer(null, 204);
    await signingIn;

    const again = session.read();
    answer(OFFICE);
    expect(await again).toEqual(OFFICE);
  });

  it.each([
    [500, { code: 'internal-error' }],
    [504, null],
    // The page of something that stands between us and the API.
    [401, null],
    [200, { login: 'office', role: 'somebody' }],
  ])('is unknown after %i %j, and is asked again later', async (status, body) => {
    const reading = session.read();
    answer(body, status);
    await expect(reading).rejects.toThrow();

    const again = session.read();
    answer(OFFICE);
    expect(await again).toEqual(OFFICE);
  });
});
