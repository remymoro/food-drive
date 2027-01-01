import { Login, Password, watchedSince } from '@food-drive/identity-domain';
import type { Clock, IdGenerator } from '@food-drive/shared-application';
import { DomainError } from '@food-drive/shared-domain';
import type { AccountRepository } from './account.repository.js';
import type { OpenedSession, OpenSession } from './open-session.js';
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
    private readonly openSession: OpenSession,
  ) {}

  /** One refusal for every reason: it never says whether the account exists. */
  async execute(command: SignInCommand): Promise<OpenedSession> {
    const login = Login.parse(command.login);
    const attempt = await this.countAttempt(login?.value ?? '', command.address);
    const account = login && (await this.accounts.findByLogin(login));
    const password = Password.typed(command.password);
    const isRight = await this.hasher.verify(password, account?.passwordHash);
    if (!account?.isActive || !isRight) {
      await this.attempts.markFailed(attempt.id);
      throw new DomainError('sign-in-refused', 'The login or the password is wrong.');
    }
    await this.attempts.clearAfterSuccess(attempt);
    return this.openSession.execute(account.id);
  }

  /** Reserve before the password check, without holding the reservation lock during it. */
  private async countAttempt(login: string, address: string): Promise<SignInAttempt> {
    const at = this.clock.now();
    const since = watchedSince(at);
    const attempt = { id: this.ids.next(), login, address, at };
    await this.attempts.reserve(attempt, since);
    return attempt;
  }
}
