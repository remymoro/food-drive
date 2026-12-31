import { argon2, randomBytes } from 'node:crypto';
import { promisify } from 'node:util';
import type { PasswordHasher } from '@food-drive/identity-application';
import type { Password } from '@food-drive/identity-domain';

const derive = promisify(argon2);

/** The settings that OWASP recommends: 19 MiB of memory, two passes. */
const COST = { memory: 19_456, passes: 2, parallelism: 1 };
const HASH_BYTES = 32;
const SALT_BYTES = 16;

/** Argon2id, from Node itself. The hash carries its settings, so they can change later. */
export class Argon2PasswordHasher implements PasswordHasher {
  async hash(password: Password): Promise<string> {
    const salt = randomBytes(SALT_BYTES);
    const hash = await derive('argon2id', {
      message: password.reveal(),
      nonce: salt,
      tagLength: HASH_BYTES,
      ...COST,
    });
    const { memory, passes, parallelism } = COST;
    return `$argon2id$v=19$m=${memory},t=${passes},p=${parallelism}$${encode(salt)}$${encode(hash)}`;
  }
}

/** Base64 without its padding, as every Argon2 tool writes it. */
function encode(bytes: Buffer): string {
  return bytes.toString('base64').replaceAll('=', '');
}
