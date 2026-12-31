import { DomainError } from '@food-drive/shared-domain';

/** Value object: the name typed to sign in. Capitals and spaces around do not count. */
export class Login {
  private constructor(readonly value: string) {}

  static create(typed: string): Login {
    const login = Login.parse(typed);
    if (!login) {
      throw new DomainError('login-invalid', 'A login has 3 to 100 characters, without a space.');
    }
    return login;
  }

  /** To sign in: a text that cannot be a login is no error, it only matches no account. */
  static parse(typed: string): Login | undefined {
    const value = typed.normalize('NFKC').trim().toLowerCase();
    return /^\S{3,100}$/u.test(value) ? new Login(value) : undefined;
  }

  /** For a login that was already accepted. */
  static restore(value: string): Login {
    return new Login(value);
  }
}
