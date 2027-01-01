import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CurrentSession } from './current-session.js';
import { SignInPage } from './sign-in-page.js';

let api: HttpTestingController;
let page: HTMLElement;
let goTo: ReturnType<typeof vi.spyOn>;
let whenStable: () => Promise<unknown>;

beforeEach(async () => {
  TestBed.configureTestingModule({
    providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
  });
  api = TestBed.inject(HttpTestingController);
  goTo = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
  const fixture = TestBed.createComponent(SignInPage);
  page = fixture.nativeElement;
  // Only an element of the document can have the focus.
  document.body.append(page);
  whenStable = () => fixture.whenStable();
  await whenStable();
});
afterEach(() => {
  page.remove();
  api.verify();
});

const find = <Found extends Element>(selector: string) => page.querySelector<Found>(selector)!;
const field = (name: 'login' | 'password') => find<HTMLInputElement>(`#${name}`);
const alert = () => find('[role=alert]').textContent?.trim();
const account = () => TestBed.inject(CurrentSession).account();

async function send(login: string, password: string): Promise<void> {
  for (const [input, value] of [[field('login'), login], [field('password'), password]] as const) {
    input.value = value;
    input.dispatchEvent(new Event('input'));
  }
  find<HTMLButtonElement>('button').click();
  await whenStable();
}
/** The API answers, then the page has the time to change. */
async function answer(method: string, body: object | null, status = 200): Promise<void> {
  const request = api.expectOne({ method, url: '/api/session' });
  request.flush(body, { status, statusText: 'x' });
  await new Promise((resolve) => setTimeout(resolve));
  await whenStable();
}

describe('signing in', () => {
  it.each([
    [{ login: 'agen', role: 'center', centerId: 'center-1' }, '/centre'],
    [{ login: 'agen', role: 'administrator' }, '/admin'],
  ])('sends what was typed, then opens the space of %j', async (session, space) => {
    await send('agen', 'correct horse');
    const [request] = api.match('/api/session');
    expect([request?.request.method, request?.request.body]).toEqual([
      'POST',
      { login: 'agen', password: 'correct horse' },
    ]);
    request?.flush(null, { status: 204, statusText: 'x' });
    await new Promise((resolve) => setTimeout(resolve));

    await answer('GET', session);

    expect(account()).toEqual(session);
    expect(goTo.mock.calls).toEqual([[space, { replaceUrl: true }]]);
    expect(alert()).toBe('');
  });

  it('sends nothing while something is missing, and goes to the first empty field', async () => {
    await send('', '');

    expect(find('#login-problem').textContent).toBe('Écrivez votre identifiant.');
    expect(find('#password-problem').textContent).toBe('Écrivez votre mot de passe.');
    expect(document.activeElement).toBe(field('login'));
  });

  it('asks nothing twice when the button is pressed again too soon', async () => {
    await send('agen', 'correct horse');
    find<HTMLButtonElement>('button').click();

    expect(find('button').textContent).toContain('en cours');
    await answer('POST', { code: 'sign-in-refused' }, 401);
  });
});

describe('a refusal', () => {
  it.each([
    [401, { code: 'sign-in-refused' }, 'L’identifiant ou le mot de passe n’est pas le bon.'],
    [429, { code: 'too-many-attempts' }, 'Il y a eu trop d’essais. Attendez 15 minutes'],
    [500, { code: 'internal-error', errorId: '1234' }, 'Le serveur ne répond pas.'],
    [504, null, 'Le serveur ne répond pas.'],
    [400, { code: 'request-invalid' }, 'La connexion n’a pas marché.'],
  ])('%i %j is explained in French', async (status, body, message) => {
    await send('agen', 'battery staple');

    await answer('POST', body, status);

    expect(alert()).toContain(message);
    expect(account()).toBeUndefined();
    expect(goTo).not.toHaveBeenCalled();
  });

  it('keeps the login, and waits for the password again', async () => {
    await send('agen', 'battery staple');

    await answer('POST', { code: 'sign-in-refused' }, 401);

    expect([field('login').value, field('password').value]).toEqual(['agen', '']);
    expect(document.activeElement).toBe(field('password'));
    expect(find('#password-problem').textContent).toBe('');
  });

  it('is forgotten as soon as somebody tries again', async () => {
    await send('agen', 'battery staple');
    await answer('POST', { code: 'sign-in-refused' }, 401);

    await send('agen', 'correct horse');

    expect(alert()).toBe('');
    await answer('POST', { code: 'sign-in-refused' }, 401);
  });

  it('says so when the API answers something else than a session', async () => {
    await send('agen', 'correct horse');
    await answer('POST', null, 204);

    await answer('GET', { login: 'agen', role: 'volunteer' });

    expect(alert()).toContain('La connexion n’a pas marché.');
    expect(account()).toBeUndefined();
  });
});
