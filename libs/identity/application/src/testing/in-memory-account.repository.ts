import { Account, type AccountSnapshot, type Login } from '@food-drive/identity-domain';
import { DomainError } from '@food-drive/shared-domain';
import type { AccountRepository } from '../account.repository.js';

export class InMemoryAccountRepository implements AccountRepository {
  readonly #rows: AccountSnapshot[] = [];

  async add(account: Account): Promise<void> {
    const row = account.toSnapshot();
    if (this.#rows.some(({ login }) => login === row.login)) {
      throw new DomainError('login-taken', 'Another account has this login.');
    }
    if (row.role.kind === 'administrator' && this.#rows.some(isAdministrator)) {
      throw new DomainError('administrator-exists', 'There is already an administrator.');
    }
    const { role } = row;
    if (role.kind === 'center' && this.#rows.some((other) => isOf(role.centerId, other))) {
      throw new DomainError('center-has-account', 'This center already has its account.');
    }
    this.#rows.push(row);
  }

  async save(account: Account): Promise<void> {
    const row = account.toSnapshot();
    const index = this.#rows.findIndex(({ id }) => id === row.id);
    this.#rows[index] = row;
  }

  async findById(id: string): Promise<Account | undefined> {
    const row = this.#rows.find((other) => other.id === id);
    return row && Account.restore(row);
  }

  async findByLogin(login: Login): Promise<Account | undefined> {
    const row = this.#rows.find((other) => other.login === login.value);
    return row && Account.restore(row);
  }

  /** For assertions only: what was saved. */
  all(): AccountSnapshot[] {
    return this.#rows;
  }
}

function isAdministrator({ role }: AccountSnapshot): boolean {
  return role.kind === 'administrator';
}

function isOf(centerId: string, { role }: AccountSnapshot): boolean {
  return role.kind === 'center' && role.centerId === centerId;
}
