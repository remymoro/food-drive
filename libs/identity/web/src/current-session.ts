import { HttpClient } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { type SessionBody, sessionSchema } from '@food-drive/identity-contract';
import { firstValueFrom } from 'rxjs';

/** Who is signed in on this browser. The cookie of the session stays out of reach. */
@Injectable({ providedIn: 'root' })
export class CurrentSession {
  private readonly http = inject(HttpClient);
  private readonly current = signal<SessionBody | undefined>(undefined);

  readonly account = this.current.asReadonly();

  /** Rejects with the answer of the API when it refuses. */
  async signIn(login: string, password: string): Promise<void> {
    await firstValueFrom(this.http.post('/api/session', { login, password }));
    this.current.set(sessionSchema.parse(await firstValueFrom(this.http.get('/api/session'))));
  }
}
