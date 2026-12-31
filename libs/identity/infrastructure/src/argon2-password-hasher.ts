import { argon2, randomBytes, timingSafeEqual } from 'node:crypto';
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
    const { memory, passes, parallelism } = COST;
    const hash = await derive('argon2id', { ...COST, ...inputOf(password, salt) });
    return `$argon2id$v=19$m=${memory},t=${passes},p=${parallelism}$${encode(salt)}$${encode(hash)}`;
  }

  async verify(password: Password, stored: string | undefined): Promise<boolean> {
    if (stored === undefined) {
      await this.hash(password);
      return false;
    }
    const { salt, hash, ...cost } = read(stored);
    const candidate = await derive('argon2id', { ...cost, ...inputOf(password, salt) });
    return timingSafeEqual(candidate, hash);
  }
}

function inputOf(password: Password, salt: Buffer) {
  return { message: password.reveal(), nonce: salt, tagLength: HASH_BYTES };
}

const FORMAT = /^\$argon2id\$v=19\$m=(\d+),t=(\d+),p=(\d+)\$([\w+/]+)\$([\w+/]+)$/;

function read(stored: string) {
  const [, memory, passes, parallelism, salt = '', hash = ''] = FORMAT.exec(stored) ?? [];
  if (hash === '') {
    throw new Error('This is not a hash of a password.');
  }
  return {
    memory: Number(memory),
    passes: Number(passes),
    parallelism: Number(parallelism),
    salt: Buffer.from(salt, 'base64'),
    hash: Buffer.from(hash, 'base64'),
  };
}

/** Base64 without its padding, as every Argon2 tool writes it. */
function encode(bytes: Buffer): string {
  return bytes.toString('base64').replaceAll('=', '');
}
