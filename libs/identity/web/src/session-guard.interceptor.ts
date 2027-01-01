import type { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { ACCOUNT_HEADER } from '@food-drive/identity-contract';
import { map, tap, throwError } from 'rxjs';
import { CurrentSession, refusalCode } from './current-session.js';

/** Signing in, reading the session and signing out: the only requests open to everybody. */
const PUBLIC = '/api/session';

/**
 * A request leaves for the account on the screen, and its answer comes back to this account
 * only. The cookie alone cannot promise it: another tab may have changed it a moment ago.
 * When the API says that the session is over, the account leaves the screen.
 */
export const guardSession: HttpInterceptorFn = (request, next) => {
  if (request.url === PUBLIC) {
    return next(request);
  }
  const session = inject(CurrentSession);
  const router = inject(Router);
  const account = session.account();
  if (account === undefined) {
    return throwError(() => new Error('Nobody is signed in: the request was not sent.'));
  }
  const isStillThere = () => session.account() === account;
  return next(request.clone({ setHeaders: { [ACCOUNT_HEADER]: account.accountId } })).pipe(
    map((event) => {
      if (!isStillThere()) {
        throw new Error('This answer belongs to an account that left.');
      }
      return event;
    }),
    tap({
      error: (error: unknown) => {
        // A late refusal says nothing about somebody who signed in since.
        if (!isStillThere()) {
          return;
        }
        const code = refusalCode(error);
        if (code === 'not-signed-in') {
          session.expire();
          void router.navigateByUrl('/connexion', { replaceUrl: true });
        } else if (code === 'account-changed') {
          session.startAgain();
        }
      },
    }),
  );
};
