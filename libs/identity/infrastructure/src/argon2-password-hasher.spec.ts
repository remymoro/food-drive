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

  it('is only recognised by the same password', async () => {
    const hash = await hasher.hash(password);

    expect(await hasher.verify(password, hash)).toBe(true);
    expect(await hasher.verify(Password.typed('correct horsf'), hash)).toBe(false);
    expect(await hasher.verify(Password.typed(''), hash)).toBe(false);
  });

  it('is still recognised with the settings of another time', async () => {
    const salt = Buffer.alloc(16, 7);
    const old = argon2Sync('argon2id', {
      message: 'correct horse',
      nonce: salt,
      memory: 64,
      passes: 1,
      parallelism: 2,
      tagLength: 32,
    });
    const text = (bytes: Buffer) => bytes.toString('base64').replaceAll('=', '');
    const stored = `$argon2id$v=19$m=64,t=1,p=2$${text(salt)}$${text(old)}`;

    expect(await hasher.verify(password, stored)).toBe(true);
    expect(await hasher.verify(Password.typed('other'), stored)).toBe(false);
  });

  it('is a crash, not a refusal, when what is stored is damaged', async () => {
    await expect(hasher.verify(password, 'correct horse')).rejects.toThrow('not a hash');
  });

  it('takes about the same time without any account', async () => {
    const hash = await hasher.hash(password);
    const timeOf = async (stored: string | undefined) => {
      const start = performance.now();
      for (let time = 0; time < 5; time += 1) {
        await hasher.verify(password, stored);
      }
      return performance.now() - start;
    };

    expect(await timeOf(undefined)).toBeGreaterThan((await timeOf(hash)) / 3);
  });
});
