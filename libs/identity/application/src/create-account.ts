import { Account, Login, Password, type Role } from '@food-drive/identity-domain';
import type { IdGenerator } from '@food-drive/shared-application';
import type { AccountRepository } from './account.repository.js';
import type { PasswordHasher } from './password-hasher.js';

export interface CreateAccountCommand {
  login: string;
  password: string;
  role: Role;
}

export class CreateAccount {
  constructor(
    private readonly accounts: AccountRepository,
    private readonly hasher: PasswordHasher,
    private readonly ids: IdGenerator,
  ) {}

  /** @returns the id of the new account */
  async execute({ role, ...typed }: CreateAccountCommand): Promise<string> {
    const login = Login.create(typed.login);
    const password = Password.choose(typed.password, login);

    const passwordHash = await this.hasher.hash(password);
    const account = Account.open({ id: this.ids.next(), login, passwordHash, role });
    await this.accounts.add(account);
    return account.id;
  }
}
