import { expect, it } from 'vitest';
import { Signature } from './index.js';

it('a signature needs an author', () => {
  expect(() => Signature.create(' ', new Date('2027-01-12T10:00:00Z'))).toThrow(
    expect.objectContaining({ code: 'signature-author-required' }),
  );
});
