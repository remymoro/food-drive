import { describe, expect, it } from 'vitest';
import { DomainError } from './index.js';

describe('DomainError', () => {
  it('carries a stable code next to its message', () => {
    const error = new DomainError('store-unknown', 'This store does not exist.');

    expect(error).toMatchObject({ code: 'store-unknown', message: 'This store does not exist.' });
  });

  it('can be told apart from a crash', () => {
    expect(new DomainError('any', 'Any.')).toBeInstanceOf(DomainError);
    expect(new TypeError('crash')).not.toBeInstanceOf(DomainError);
  });
});
