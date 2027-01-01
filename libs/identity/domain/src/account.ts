import { Login } from './login.js';

export interface AccountSnapshot {
  id: string;
  login: string;
  /** What is left of the password: enough to check it, not to find it again. */
  passwordHash: string;
  active: boolean;
}

/** Aggregate: who may sign in. */
export class Account {
  private constructor(
    readonly id: string,
    readonly login: Login,
    readonly passwordHash: string,
    private active: boolean,
  ) {}

  static open({ id, login, passwordHash }: { id: string; login: Login; passwordHash: string }) {
    return new Account(id, login, passwordHash, true);
  }

  /** Rebuilds an account that was already accepted. */
  static restore({ id, login, passwordHash, active }: AccountSnapshot): Account {
    return new Account(id, Login.restore(login), passwordHash, active);
  }

  get isActive(): boolean {
    return this.active;
  }

  /** It stays known, because past actions are signed with its id. */
  deactivate(): void {
    this.active = false;
  }

  toSnapshot(): AccountSnapshot {
    return {
      id: this.id,
      login: this.login.value,
      passwordHash: this.passwordHash,
      active: this.active,
    };
  }
}
