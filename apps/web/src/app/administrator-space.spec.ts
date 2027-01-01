import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { CurrentSession } from '@food-drive/identity-web';
import { describe, expect, it } from 'vitest';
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
});
