import type { Routes } from '@angular/router';
import {
  onlyFor,
  onlySignedOut,
  ServerUnreachablePage,
  SignInPage,
  toOwnSpace,
} from '@food-drive/identity-web';

/** The addresses are in French: people see them. */
export const routes: Routes = [
  {
    path: 'connexion',
    title: 'Connexion — Collecte alimentaire',
    canActivate: [onlySignedOut],
    component: SignInPage,
  },
  {
    // One route keeps the form alive when starting a creation from a selected food drive.
    matcher: (segments) => {
      if (segments[0]?.path !== 'admin') return null;
      if (segments.length === 1) return { consumed: segments };
      if (segments.length === 3 && segments[1].path === 'collectes') {
        return { consumed: segments, posParams: { id: segments[2] } };
      }
      return null;
    },
    title: 'Administration — Collecte alimentaire',
    canMatch: [onlyFor('administrator')],
    loadComponent: async () => (await import('./administrator-space.js')).AdministratorSpace,
  },
  {
    path: 'centre',
    title: 'Mon centre — Collecte alimentaire',
    canMatch: [onlyFor('center')],
    loadComponent: async () => (await import('./center-space.js')).CenterSpace,
  },
  {
    path: 'serveur-injoignable',
    title: 'Serveur injoignable — Collecte alimentaire',
    component: ServerUnreachablePage,
  },
  {
    path: 'donnees-conservees',
    title: 'Les données conservées — Collecte alimentaire',
    loadComponent: async () => (await import('./kept-data-page.js')).KeptDataPage,
  },
  { path: '**', canActivate: [toOwnSpace], children: [] },
];
