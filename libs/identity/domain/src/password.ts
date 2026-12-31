import { DomainError } from '@food-drive/shared-domain';
import type { Login } from './login.js';

const SHORTEST = 12;
const LONGEST = 128;

/** Value object: a password that somebody has just typed. It is never kept as it is. */
export class Password {
  readonly #text: string;

  private constructor(text: string) {
    this.#text = text;
  }

  /** To sign in: no rule is checked, since a refusal would say something about the account. */
  static typed(text: string): Password {
    return new Password(text.normalize('NFKC'));
  }

  /** For an account. Length protects better than a mix of signs, so that is the only demand. */
  static choose(text: string, login: Login): Password {
    const password = Password.typed(text);
    const length = [...password.reveal()].length;
    if (length < SHORTEST) {
      throw new DomainError('password-too-short', `A password has at least ${SHORTEST} characters.`);
    }
    if (length > LONGEST) {
      throw new DomainError('password-too-long', `A password has at most ${LONGEST} characters.`);
    }
    if (password.reveal().toLowerCase().includes(login.value)) {
      throw new DomainError('password-contains-login', 'A password does not contain the login.');
    }
    return password;
  }

  /** Only for the adapter that turns it into a hash. */
  reveal(): string {
    return this.#text;
  }

  toString(): string {
    return '[password]';
  }

  toJSON(): string {
    return this.toString();
  }
}
