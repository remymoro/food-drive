import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { type SessionBody, sessionSchema } from '@food-drive/identity-contract';
import { firstValueFrom } from 'rxjs';

/** Checking a password is slow on purpose, but never that slow: the server is gone. */
const LONGEST_WAIT = { timeout: 15_000 };

/** Who is signed in on this browser. The cookie of the session stays out of reach. */
@Injectable({ providedIn: 'root' })
export class CurrentSession {
  private readonly http = inject(HttpClient);
  private readonly current = signal<SessionBody | undefined>(undefined);
  private isKnown = false;

  readonly account = this.current.asReadonly();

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
  }

  private async ask(): Promise<SessionBody | undefined> {
    try {
      return sessionSchema.parse(await firstValueFrom(this.http.get('/api/session', LONGEST_WAIT)));
    } catch (error) {
      if (error instanceof HttpErrorResponse && error.error?.code === 'not-signed-in') {
        return undefined;
      }
      throw error;
    }
  }
}
