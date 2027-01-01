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
    path: 'admin',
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
