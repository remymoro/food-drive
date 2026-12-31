import { DomainError } from '@food-drive/shared-domain';

/** Value object: the name typed to sign in. Capitals and spaces around do not count. */
export class Login {
  private constructor(readonly value: string) {}

  static create(typed: string): Login {
    const value = typed.normalize('NFKC').trim().toLowerCase();
    if (!/^\S{3,100}$/u.test(value)) {
      throw new DomainError('login-invalid', 'A login has 3 to 100 characters, without a space.');
    }
    return new Login(value);
  }

  /** For a login that was already accepted. */
  static restore(value: string): Login {
    return new Login(value);
  }
}
