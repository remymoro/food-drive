import { assertFewEnough, Login, Password, watchedSince } from '@food-drive/identity-domain';
import type { Clock, IdGenerator } from '@food-drive/shared-application';
import { DomainError } from '@food-drive/shared-domain';
import type { AccountRepository } from './account.repository.js';
import type { PasswordHasher } from './password-hasher.js';
import type { SignInAttempt, SignInAttemptRepository } from './sign-in-attempt.repository.js';

export interface SignInCommand {
  login: string;
  password: string;
  /** Where the request comes from on the network. */
  address: string;
}

export class SignIn {
  constructor(
    private readonly accounts: AccountRepository,
    private readonly hasher: PasswordHasher,
    private readonly attempts: SignInAttemptRepository,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
  ) {}

  /** One refusal for every reason: it never says whether the account exists. */
  async execute(command: SignInCommand): Promise<{ accountId: string }> {
    const login = Login.parse(command.login);
    const attempt = await this.countAttempt(login?.value ?? '', command.address);
    const account = login && (await this.accounts.findByLogin(login));
    const password = Password.typed(command.password);
    const isRight = await this.hasher.verify(password, account?.passwordHash);
    if (!account || !isRight) {
      throw new DomainError('sign-in-refused', 'The login or the password is wrong.');
    }
    await this.attempts.removeLike(attempt);
    return { accountId: account.id };
  }

  /**
   * Written before the password is checked: attempts sent all together see each other. One
   * that is refused here is not kept, or insisting would make the wait longer and longer.
   */
  private async countAttempt(login: string, address: string): Promise<SignInAttempt> {
    const at = this.clock.now();
    const since = watchedSince(at);
    const attempt = { id: this.ids.next(), login, address, at };
    await this.attempts.removeBefore(since);
    await this.attempts.add(attempt);
    try {
      assertFewEnough(await this.attempts.countLike(attempt, since));
    } catch (error) {
      await this.attempts.remove(attempt.id);
      throw error;
    }
    return attempt;
  }
}
