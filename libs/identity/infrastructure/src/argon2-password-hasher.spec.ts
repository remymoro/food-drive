import { argon2Sync } from 'node:crypto';
import { Password } from '@food-drive/identity-domain';
import { describe, expect, it } from 'vitest';
import { Argon2PasswordHasher } from './index.js';

const hasher = new Argon2PasswordHasher();
const password = Password.typed('correct horse');

describe('the hash of a password', () => {
  it('is written as every Argon2 tool expects, with its settings', async () => {
    const hash = await hasher.hash(password);

    const [, name, version, settings, salt = '', tag = ''] = hash.split('$');
    expect([name, version, settings]).toEqual(['argon2id', 'v=19', 'm=19456,t=2,p=1']);
    const expected = argon2Sync('argon2id', {
      message: 'correct horse',
      nonce: Buffer.from(salt, 'base64'),
      memory: 19_456,
      passes: 2,
      parallelism: 1,
      tagLength: 32,
    });
    expect(Buffer.from(tag, 'base64')).toEqual(expected);
    expect(Buffer.from(salt, 'base64')).toHaveLength(16);
  });

  it('is never the same twice', async () => {
    expect(await hasher.hash(password)).not.toBe(await hasher.hash(password));
  });
});
