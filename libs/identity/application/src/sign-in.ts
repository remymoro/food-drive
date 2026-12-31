import { Login, Password } from '@food-drive/identity-domain';
import { DomainError } from '@food-drive/shared-domain';
import type { AccountRepository } from './account.repository.js';
import type { PasswordHasher } from './password-hasher.js';

export interface SignInCommand {
  login: string;
  password: string;
}

export class SignIn {
  constructor(
    private readonly accounts: AccountRepository,
    private readonly hasher: PasswordHasher,
  ) {}

  /** One refusal for every reason: it never says whether the account exists. */
  async execute(command: SignInCommand): Promise<{ accountId: string }> {
    const login = Login.parse(command.login);
    const account = login && (await this.accounts.findByLogin(login));
    const password = Password.typed(command.password);
    const isRight = await this.hasher.verify(password, account?.passwordHash);
    if (!account || !isRight) {
      throw new DomainError('sign-in-refused', 'The login or the password is wrong.');
    }
    return { accountId: account.id };
  }
}
