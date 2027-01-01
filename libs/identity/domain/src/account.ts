import { Login } from './login.js';
import type { Role } from './role.js';

export interface AccountSnapshot {
  id: string;
  login: string;
  /** What is left of the password: enough to check it, not to find it again. */
  passwordHash: string;
  role: Role;
  active: boolean;
}

/** Aggregate: who may sign in. */
export class Account {
  private constructor(
    readonly id: string,
    readonly login: Login,
    readonly passwordHash: string,
    readonly role: Role,
    private active: boolean,
  ) {}

  static open(account: { id: string; login: Login; passwordHash: string; role: Role }): Account {
    return new Account(account.id, account.login, account.passwordHash, account.role, true);
  }

  /** Rebuilds an account that was already accepted. */
  static restore({ id, login, passwordHash, role, active }: AccountSnapshot): Account {
    return new Account(id, Login.restore(login), passwordHash, role, active);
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
      role: this.role,
      active: this.active,
    };
  }
}
