import type { Password } from '@food-drive/identity-domain';
import type { PasswordHasher } from '../password-hasher.js';

/** For tests only, and instantly: it hides nothing. */
export class ReversibleHasher implements PasswordHasher {
  /** For assertions only: how many times a password was checked. */
  checks = 0;

  async hash(password: Password): Promise<string> {
    return `hash of ${password.reveal()}`;
  }

  async verify(password: Password, hash: string | undefined): Promise<boolean> {
    this.checks += 1;
    return hash === (await this.hash(password));
  }
}
