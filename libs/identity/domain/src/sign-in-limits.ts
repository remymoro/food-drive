import { DomainError } from '@food-drive/shared-domain';

/** Told on the page /donnees-conservees. */
const WATCHED_MINUTES = 15;

/** How many attempts were made lately, the current one included. */
export interface RecentAttempts {
  sameLoginAndAddress: number;
  sameAddress: number;
  sameLogin: number;
}

/**
 * Few attempts for one login from one place. More for a place, which several people may
 * share. Many more for a login: a stranger must not lock a center out by failing on purpose.
 */
const MOST: RecentAttempts = { sameLoginAndAddress: 5, sameAddress: 20, sameLogin: 50 };

export function fewEnough(recent: RecentAttempts): boolean {
  return (
    recent.sameLoginAndAddress <= MOST.sameLoginAndAddress &&
    recent.sameAddress <= MOST.sameAddress &&
    recent.sameLogin <= MOST.sameLogin
  );
}

export function assertFewEnough(recent: RecentAttempts): void {
  if (!fewEnough(recent)) {
    throw new DomainError('too-many-attempts', 'Too many attempts. Wait a few minutes.');
  }
}

/** Older attempts no longer count. */
export function watchedSince(now: Date): Date {
  return new Date(now.getTime() - WATCHED_MINUTES * 60_000);
}
