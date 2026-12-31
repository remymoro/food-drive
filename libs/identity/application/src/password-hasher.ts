import type { Password } from '@food-drive/identity-domain';

/** Port: turns a password into a hash that cannot be turned back. */
export interface PasswordHasher {
  /** Two hashes of the same password are different. */
  hash(password: Password): Promise<string>;
  /**
   * Whether the hash comes from this password. Without a hash it says no, after the same
   * work: the time of the answer must not tell that an account does not exist.
   */
  verify(password: Password, hash: string | undefined): Promise<boolean>;
}
