import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { ACCOUNT_HEADER } from '@food-drive/identity-contract';
import { firstValueFrom } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CurrentSession } from './current-session.js';
import { guardSession } from './session-guard.interceptor.js';

const AGEN = { accountId: 'account-1', login: 'agen', role: 'center', centerId: 'center-1' };
const OVER = { code: 'not-signed-in' };
let api: HttpTestingController;
let session: CurrentSession;
let goTo: ReturnType<typeof vi.spyOn>;
let startAgain: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  TestBed.configureTestingModule({
    providers: [
      provideHttpClient(withInterceptors([guardSession])),
      provideHttpClientTesting(),
      provideRouter([]),
    ],
  });
  api = TestBed.inject(HttpTestingController);
  session = TestBed.inject(CurrentSession);
  startAgain = vi.spyOn(session, 'startAgain').mockReturnValue();
  goTo = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
});

const refuse = (url: string, body: object, status: number) =>
  api.expectOne(url).flush(body, { status, statusText: 'x' });
/** Asks for something private, and keeps the outcome instead of failing. */
const ask = (url = '/api/food-drives') =>
  firstValueFrom(TestBed.inject(HttpClient).get(url)).catch((error: unknown) => error);

async function beSignedIn(account = AGEN): Promise<void> {
  const signingIn = session.signIn('agen', 'correct horse');
  api.expectOne('/api/session').flush(null);
  await signingIn;
  const reading = session.read();
  api.expectOne('/api/session').flush(account);
  await reading;
}

describe('one account on the screen, and the same behind the requests', () => {
  beforeEach(() => beSignedIn());

  it('names the account in every private request', async () => {
    const asking = ask();
    const { request } = api.expectOne('/api/food-drives');

    expect(request.headers.get(ACCOUNT_HEADER)).toBe('account-1');
    void asking;
  });

  it('opens the page again when the API knows another account', async () => {
    const asking = ask();
    refuse('/api/food-drives', { code: 'account-changed' }, 409);

    await expect(asking).resolves.toMatchObject({ status: 409 });
    expect(startAgain).toHaveBeenCalledTimes(1);
  });

  it('never gives the data of one account to the next one', async () => {
    const late = ask();
    await beSignedIn({ ...AGEN, accountId: 'account-3', login: 'tonneins' });

    api.expectOne('/api/food-drives').flush(['what agen may see']);

    await expect(late).resolves.toBeInstanceOf(Error);
  });

  it('does not give them either once everybody left', async () => {
    const late = ask();
    const signingOut = session.signOut();
    api.expectOne({ method: 'DELETE', url: '/api/session' }).flush(null);
    await signingOut;

    api.expectOne('/api/food-drives').flush(['what agen may see']);

    await expect(late).resolves.toBeInstanceOf(Error);
  });
});

describe('a session that ends by itself', () => {
  beforeEach(() => beSignedIn());

  it('takes its account off the screen, and says why', async () => {
    const asking = ask();
    refuse('/api/food-drives', OVER, 401);
    await asking;

    expect(session.account()).toBeUndefined();
    expect(session.isExpired()).toBe(true);
    expect(goTo.mock.calls).toEqual([['/connexion', { replaceUrl: true }]]);
  });

  it('sends nothing private any more', async () => {
    const asking = ask();
    refuse('/api/food-drives', OVER, 401);
    await asking;

    await expect(ask('/api/product-families')).resolves.toBeInstanceOf(Error);

    api.expectNone('/api/product-families');
  });

  it('is only said once, however many requests were on their way', async () => {
    const asking = [ask('/api/food-drives'), ask('/api/product-families')];
    refuse('/api/food-drives', OVER, 401);
    refuse('/api/product-families', OVER, 401);
    await Promise.all(asking);

    expect(goTo).toHaveBeenCalledTimes(1);
  });

  it('does not take the next session down with a late answer', async () => {
    const late = ask();
    await beSignedIn();
    refuse('/api/food-drives', OVER, 401);
    await late;

    expect(session.account()).toEqual(AGEN);
    expect(goTo).not.toHaveBeenCalled();
  });

  it('is forgotten after the next sign-in', async () => {
    const asking = ask();
    refuse('/api/food-drives', OVER, 401);
    await asking;

    await beSignedIn();

    expect(session.isExpired()).toBe(false);
  });
});

it.each([
  [403, { code: 'not-allowed' }],
  [500, { code: 'internal-error' }],
  [401, {}],
])('another refusal leaves the session alone: %i %j', async (status, body) => {
  await beSignedIn();

  const asking = ask();
  refuse('/api/food-drives', body, status);
  await asking;

  expect(session.account()).toEqual(AGEN);
  expect(goTo).not.toHaveBeenCalled();
});

it('sends nothing private before somebody signs in', async () => {
  await expect(ask()).resolves.toBeInstanceOf(Error);

  api.expectNone('/api/food-drives');
});
