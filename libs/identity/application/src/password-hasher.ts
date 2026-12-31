import type { Password } from '@food-drive/identity-domain';

/** Port: turns a password into a hash that cannot be turned back. */
export interface PasswordHasher {
  /** Two hashes of the same password are different. */
  hash(password: Password): Promise<string>;
}
