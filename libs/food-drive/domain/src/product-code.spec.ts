import { describe, expect, it } from 'vitest';
import { ProductCode } from './product-code.js';

describe('the code of a product', () => {
  it.each(['D000123', 'd000123', ' D000123 ', 'D000123\n', '\tD000123'])(
    'is the same, however %j arrives from the bar code or the keyboard',
    (typed) => {
      expect(ProductCode.parse(typed)?.value).toBe('D000123');
    },
  );

  it.each(['3017620422003', 'A-12/B', '%'])('has no imposed shape: %s', (typed) => {
    expect(ProductCode.parse(typed)?.value).toBe(typed);
  });

  it.each(['', '   ', 'D0001 23', 'D0001\t23', 'É12', 'ß1', 'D1\u00a02'])(
    'cannot be %j, which no product can have',
    (typed) => {
      expect(ProductCode.parse(typed)).toBeUndefined();
    },
  );
});
