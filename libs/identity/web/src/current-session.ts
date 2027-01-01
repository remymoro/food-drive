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
   * Asks the API once, when the page opens: the session may have started before.
   * Rejects when there is no clear answer, which does not mean that nobody is signed in.
   */
  async read(): Promise<SessionBody | undefined> {
    if (!this.isKnown) {
      this.know(await this.ask());
    }
    return this.current();
  }

  /** Rejects with the answer of the API when it refuses. */
  async signIn(login: string, password: string): Promise<void> {
    await firstValueFrom(this.http.post('/api/session', { login, password }, LONGEST_WAIT));
    this.know(sessionSchema.parse(await firstValueFrom(this.http.get('/api/session', LONGEST_WAIT))));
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

  private know(account: SessionBody | undefined): void {
    this.current.set(account);
    this.isKnown = true;
  }
}
