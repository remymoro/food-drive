import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { DOCUMENT, inject, Injectable, signal } from '@angular/core';
import { type SessionBody, sessionSchema } from '@food-drive/identity-contract';
import { firstValueFrom } from 'rxjs';

/** Checking a password is slow on purpose, but never that slow: the server is gone. */
const LONGEST_WAIT = { timeout: 15_000 };

/** The code that the API gives with a refusal, if this is one. */
export const refusalCode = (error: unknown): unknown =>
  error instanceof HttpErrorResponse ? error.error?.code : undefined;

/** Who is signed in on this browser. The cookie of the session stays out of reach. */
@Injectable({ providedIn: 'root' })
export class CurrentSession {
  private readonly http = inject(HttpClient);
  private readonly current = signal<SessionBody | undefined>(undefined);
  private readonly expired = signal(false);
  private isKnown = false;
  /** The other tabs of this browser: they all share one session. */
  private readonly otherTabs = new BroadcastChannel('session');

  readonly account = this.current.asReadonly();
  /** The last session ended by itself, and nobody signed in since. */
  readonly isExpired = this.expired.asReadonly();

  private readonly location = inject(DOCUMENT).location;

  constructor() {
    this.otherTabs.onmessage = () => this.startAgain();
  }

  /** Opens the page again: nothing stays of the account that it showed. */
  startAgain(): void {
    this.location.reload();
  }

  /**
   * Asks the API once, when the page opens or after a sign-in: the session may also have
   * started before.
   * Rejects when there is no clear answer, which does not mean that nobody is signed in.
   */
  async read(): Promise<SessionBody | undefined> {
    if (!this.isKnown) {
      this.current.set(await this.ask());
      this.isKnown = true;
    }
    return this.current();
  }

  /**
   * Opens a session, without reading it: if the network stops just after, the session is
   * there and the password must not be asked again.
   * Rejects with the answer of the API when it refuses.
   */
  async signIn(login: string, password: string): Promise<void> {
    await firstValueFrom(this.http.post('/api/session', { login, password }, LONGEST_WAIT));
    this.isKnown = false;
    this.expired.set(false);
    this.otherTabs.postMessage('changed');
  }

  /** Rejects when the API did not answer: the session may then still be open. */
  async signOut(): Promise<void> {
    await firstValueFrom(this.http.delete('/api/session', LONGEST_WAIT));
    this.forget();
  }

  /** The API no longer knows this session. */
  expire(): void {
    this.expired.set(true);
    this.forget();
  }

  private forget(): void {
    this.current.set(undefined);
    this.isKnown = true;
    this.otherTabs.postMessage('changed');
  }

  private async ask(): Promise<SessionBody | undefined> {
    try {
      return sessionSchema.parse(await firstValueFrom(this.http.get('/api/session', LONGEST_WAIT)));
    } catch (error) {
      if (refusalCode(error) === 'not-signed-in') {
        return undefined;
      }
      throw error;
    }
  }
}
