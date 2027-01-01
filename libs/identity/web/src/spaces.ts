import { inject } from '@angular/core';
import { type CanActivateFn, RedirectCommand, Router, type UrlTree } from '@angular/router';
import type { SessionBody } from '@food-drive/identity-contract';
import { CurrentSession } from './current-session.js';

// These guards only avoid showing the wrong screen. The API protects the data.

const SPACE_OF: Record<SessionBody['role'], string> = {
  administrator: '/admin',
  center: '/centre',
};

/** Where this account belongs. Without an account, it is the sign-in page. */
export const spaceOf = (account: SessionBody | undefined): string =>
  account ? SPACE_OF[account.role] : '/connexion';

/** Lets in whoever is at home here, and takes everybody else to their own space. */
function lettingIn(isAtHome: (account: SessionBody | undefined) => boolean) {
  return async (): Promise<true | UrlTree | RedirectCommand> => {
    const router = inject(Router);
    try {
      const account = await inject(CurrentSession).read();
      return isAtHome(account) || router.parseUrl(spaceOf(account));
    } catch {
      // The address stays as it was asked: trying again then leads to the right place.
      return new RedirectCommand(router.parseUrl('/serveur-injoignable'), {
        skipLocationChange: true,
      });
    }
  };
}

/** Before the code of the space is even downloaded. */
export const onlyFor = (role: SessionBody['role']) =>
  lettingIn((account) => account?.role === role);

export const onlySignedOut: CanActivateFn = lettingIn((account) => account === undefined);

/** For an address that shows nothing by itself. */
export const toOwnSpace: CanActivateFn = lettingIn(() => false);
