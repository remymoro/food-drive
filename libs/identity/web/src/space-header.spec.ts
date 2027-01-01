import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CurrentSession } from './current-session.js';
import { SpaceHeader } from './space-header.js';

const AGEN = { accountId: 'account-1', login: 'agen', role: 'center', centerId: 'center-1' };
let api: HttpTestingController;
let header: HTMLElement;
let whenStable: () => Promise<unknown>;
let goTo: ReturnType<typeof vi.spyOn>;

beforeEach(async () => {
  TestBed.configureTestingModule({
    providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
  });
  api = TestBed.inject(HttpTestingController);
  goTo = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
  const reading = TestBed.inject(CurrentSession).read();
  api.expectOne('/api/session').flush(AGEN);
  await reading;
  const fixture = TestBed.createComponent(SpaceHeader);
  header = fixture.nativeElement;
  whenStable = () => fixture.whenStable();
  await whenStable();
});

async function signOut(status: number): Promise<void> {
  header.querySelector('button')?.click();
  api
    .expectOne({ method: 'DELETE', url: '/api/session' })
    .flush(null, { status, statusText: 'x' });
  await new Promise((resolve) => setTimeout(resolve));
  await whenStable();
}
const account = () => TestBed.inject(CurrentSession).account();
const alert = () => header.querySelector('[role=alert]')?.textContent?.trim();

describe('signing out', () => {
  it('asks once, however many times the button is pressed', async () => {
    const button = header.querySelector('button');
    button?.click();
    button?.click();
    await whenStable();

    expect(button?.getAttribute('aria-disabled')).toBe('true');
    expect(button?.textContent).toContain('en cours');
    button?.click();

    // expectOne() fails when there are two.
    api.expectOne({ method: 'DELETE', url: '/api/session' }).flush(null);
    await new Promise((resolve) => setTimeout(resolve));
    expect(goTo).toHaveBeenCalledTimes(1);
  });

  it('forgets who was there, then asks who comes next', async () => {
    expect(header.textContent).toContain('agen');

    await signOut(204);

    expect(account()).toBeUndefined();
    expect(await TestBed.inject(CurrentSession).read()).toBeUndefined();
    expect(goTo.mock.calls).toEqual([['/connexion', { replaceUrl: true }]]);
  });

  it('never pretends: without an answer, the session may still be open', async () => {
    await signOut(504);

    expect(alert()).toContain('Vous êtes encore connecté');
    expect(account()).toEqual(AGEN);
    expect(goTo).not.toHaveBeenCalled();
  });

  it('can be tried again', async () => {
    await signOut(504);
    await signOut(204);

    expect(account()).toBeUndefined();
  });
});
