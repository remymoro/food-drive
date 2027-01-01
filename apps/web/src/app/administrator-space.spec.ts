import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { CurrentSession } from '@food-drive/identity-web';
import { describe, expect, it, vi } from 'vitest';
import { AdministratorSpace } from './administrator-space.js';

describe('creation comes from the API session role', () => {
  it.each([
    ['administrator', true],
    ['center', false],
  ])('%s sees creation: %s', async (role, expected) => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(), provideHttpClientTesting(), provideRouter([]),
        { provide: CurrentSession, useValue: { account: () => ({ login: 'test-account', role }) } },
      ],
    });
    const fixture = TestBed.createComponent(AdministratorSpace);
    fixture.detectChanges();
    TestBed.tick();
    const api = TestBed.inject(HttpTestingController);
    api.expectOne('/api/food-drives').flush([]);
    await fixture.whenStable();
    const buttons = [...(fixture.nativeElement as HTMLElement).querySelectorAll('button')];
    expect(buttons.some(button => button.textContent?.includes('Créer une collecte'))).toBe(expected);
    api.verify();
  });

  it('keeps an open form when clicking the Collectes navigation link', async () => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(), provideHttpClientTesting(), provideRouter([]),
        { provide: CurrentSession, useValue: { account: () => ({ login: 'office', role: 'administrator' }) } },
      ],
    });
    const fixture = TestBed.createComponent(AdministratorSpace);
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    fixture.detectChanges();
    TestBed.tick();
    const api = TestBed.inject(HttpTestingController);
    api.expectOne('/api/food-drives').flush([]);
    await fixture.whenStable();

    const root = fixture.nativeElement as HTMLElement;
    const create = [...root.querySelectorAll('button')].find((b) => b.textContent?.includes('Créer une collecte'));
    create?.click();
    await fixture.whenStable();
    navigate.mockClear();

    const navLink = root.querySelector<HTMLAnchorElement>('nav a[href="/admin"]')!;
    expect(navLink.getAttribute('aria-disabled')).toBe('true');
    const event = new MouseEvent('click', { cancelable: true, bubbles: true });
    navLink.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    expect(navigate).not.toHaveBeenCalled();
    expect(root.querySelector('form')).not.toBeNull();
    api.verify();
  });
});
