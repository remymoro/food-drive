import { randomBytes } from 'node:crypto';
import type { TokenGenerator } from '@food-drive/identity-application';

/** 256 bits of chance, written with letters that a cookie accepts. */
export class RandomTokens implements TokenGenerator {
  next(): string {
    return randomBytes(32).toString('base64url');
  }
}
