import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { CurrentSession } from '@food-drive/identity-web';
import { describe, expect, it } from 'vitest';
import { routes } from './routes.js';

const NOBODY = undefined;
const OFFICE = { login: 'office', role: 'administrator' };
const AGEN = { login: 'agen', role: 'center', centerId: 'center-1' };

describe('the addresses of the website', () => {
  it.each([
    [NOBODY, '/', '/connexion', 'Collecte alimentaire'],
    [NOBODY, '/centre', '/connexion', 'Collecte alimentaire'],
    [OFFICE, '/', '/admin', 'Administration'],
    [OFFICE, '/centre', '/admin', 'Administration'],
    [AGEN, '/', '/centre', 'Mon centre'],
    [AGEN, '/admin', '/centre', 'Mon centre'],
    [AGEN, '/admin/collectes/drive', '/centre', 'Mon centre'],
    [AGEN, '/centre/collectes/drive', '/centre/collectes/drive', 'Mon centre'],
    [NOBODY, '/centre/collectes/drive', '/connexion', 'Collecte alimentaire'],
    [NOBODY, '/admin/collectes/drive', '/connexion', 'Collecte alimentaire'],
    [OFFICE, '/admin/collectes/drive', '/admin/collectes/drive', 'Administration'],
    [NOBODY, '/donnees-conservees', '/donnees-conservees', 'Les données conservées'],
    [AGEN, '/donnees-conservees', '/donnees-conservees', 'Les données conservées'],
    [AGEN, '/nowhere', '/centre', 'Mon centre'],
  ])('%j asks for %s and gets %s', async (account, asked, url, title) => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes),
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: CurrentSession,
          useValue: { read: async () => account, account: () => account, isExpired: () => false },
        },
      ],
    });

    const site = await RouterTestingHarness.create(asked);

    expect(TestBed.inject(Router).url).toBe(url);
    expect(site.routeNativeElement?.querySelector('h1')?.textContent).toBe(title);
  });
});
