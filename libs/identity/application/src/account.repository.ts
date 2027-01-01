import type { Account, Login } from '@food-drive/identity-domain';

/** Port: where accounts are kept. */
export interface AccountRepository {
  /** Refuses with `login-taken` when another account has the same login. */
  add(account: Account): Promise<void>;
  /** Saves a change of an account that was already added. */
  save(account: Account): Promise<void>;
  findById(id: string): Promise<Account | undefined>;
  findByLogin(login: Login): Promise<Account | undefined>;
}
