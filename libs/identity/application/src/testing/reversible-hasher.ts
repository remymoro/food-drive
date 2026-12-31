import type { Password } from '@food-drive/identity-domain';
import type { PasswordHasher } from '../password-hasher.js';

/** For tests only, and instantly: it hides nothing. */
export class ReversibleHasher implements PasswordHasher {
  async hash(password: Password): Promise<string> {
    return `hash of ${password.reveal()}`;
  }
}
