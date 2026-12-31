import { Login } from './login.js';

export interface AccountSnapshot {
  id: string;
  login: string;
  /** What is left of the password: enough to check it, not to find it again. */
  passwordHash: string;
}

/** Aggregate: who may sign in. */
export class Account {
  private constructor(
    readonly id: string,
    readonly login: Login,
    readonly passwordHash: string,
  ) {}

  static open({ id, login, passwordHash }: { id: string; login: Login; passwordHash: string }) {
    return new Account(id, login, passwordHash);
  }

  /** Rebuilds an account that was already accepted. */
  static restore({ id, login, passwordHash }: AccountSnapshot): Account {
    return new Account(id, Login.restore(login), passwordHash);
  }

  toSnapshot(): AccountSnapshot {
    return { id: this.id, login: this.login.value, passwordHash: this.passwordHash };
  }
}
