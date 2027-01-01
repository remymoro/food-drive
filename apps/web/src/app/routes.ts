import type { Routes, UrlSegment } from '@angular/router';
import {
  onlyFor,
  onlySignedOut,
  ServerUnreachablePage,
  SignInPage,
  toOwnSpace,
} from '@food-drive/identity-web';

/** One route keeps the view alive when selecting or leaving a food drive. */
const spaceMatcher = (root: string) => (segments: UrlSegment[]) => {
  if (segments[0]?.path !== root) return null;
  if (segments.length === 1) return { consumed: segments };
  if (segments.length === 3 && segments[1].path === 'collectes') {
    return { consumed: segments, posParams: { id: segments[2] } };
  }
  return null;
};

/** The addresses are in French: people see them. */
export const routes: Routes = [
  {
    path: 'connexion',
    title: 'Connexion — Collecte alimentaire',
    canActivate: [onlySignedOut],
    component: SignInPage,
  },
  {
    matcher: spaceMatcher('admin'),
    title: 'Administration — Collecte alimentaire',
    canMatch: [onlyFor('administrator')],
    loadComponent: async () => (await import('./administrator-space.js')).AdministratorSpace,
  },
  {
    matcher: spaceMatcher('centre'),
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
