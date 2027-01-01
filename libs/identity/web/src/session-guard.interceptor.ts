import type { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { tap, throwError } from 'rxjs';
import { CurrentSession, isNotSignedIn } from './current-session.js';

/** Signing in, reading the session and signing out: the only requests open to everybody. */
const PUBLIC = '/api/session';

/**
 * A request only leaves for the account on the screen. When the API says that its session is
 * over, the screen goes away: what it showed belongs to an account that left.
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
  return next(request).pipe(
    tap({
      error: (error: unknown) => {
        // A late answer says nothing about somebody who signed in since.
        if (isNotSignedIn(error) && session.account() === account) {
          session.expire();
          void router.navigateByUrl('/connexion', { replaceUrl: true });
        }
      },
    }),
  );
};
