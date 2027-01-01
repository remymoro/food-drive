import { HttpErrorResponse } from '@angular/common/http';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import type { SessionBody } from '@food-drive/identity-contract';
import { describe, expect, it } from 'vitest';
import { CurrentSession } from './current-session.js';
import { onlyFor, onlySignedOut, toOwnSpace } from './spaces.js';

@Component({ template: '' })
class Screen {}

/** Where somebody really arrives when they ask for this address. */
async function arrive(read: () => Promise<SessionBody | undefined>, address: string) {
  TestBed.configureTestingModule({
    providers: [
      { provide: CurrentSession, useValue: { read } },
      provideRouter([
        { path: '', pathMatch: 'full', canActivate: [toOwnSpace], component: Screen },
        { path: 'connexion', canActivate: [onlySignedOut], component: Screen },
        { path: 'admin', canMatch: [onlyFor('administrator')], component: Screen },
        { path: 'centre', canMatch: [onlyFor('center')], component: Screen },
        { path: 'serveur-injoignable', component: Screen },
      ]),
    ],
  });
  await RouterTestingHarness.create(address);
  return TestBed.inject(Router).url;
}

const NOBODY = undefined;
const OFFICE: SessionBody = { accountId: 'account-2', login: 'office', role: 'administrator' };
const AGEN: SessionBody = { accountId: 'account-1', login: 'agen', role: 'center', centerId: 'center-1' };
const ADDRESSES = ['/', '/connexion', '/admin', '/centre'];

describe('each role has its own space', () => {
  it.each(ADDRESSES)('nobody signed in: %s leads to the sign-in page', async (address) => {
    expect(await arrive(async () => NOBODY, address)).toBe('/connexion');
  });

  it.each(ADDRESSES)('the administrator: %s leads to /admin', async (address) => {
    expect(await arrive(async () => OFFICE, address)).toBe('/admin');
  });

  it.each(ADDRESSES)('a center: %s leads to /centre', async (address) => {
    expect(await arrive(async () => AGEN, address)).toBe('/centre');
  });
});

it.each(ADDRESSES)(
  'a silent server is not taken for somebody signed out, at %s',
  async (address) => {
    const silent = () => Promise.reject(new HttpErrorResponse({ status: 0 }));

    expect(await arrive(silent, address)).toBe('/serveur-injoignable');
  },
);
