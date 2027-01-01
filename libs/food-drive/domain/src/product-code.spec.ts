import { describe, expect, it } from 'vitest';
import { ProductCode } from './product-code.js';

describe('the code of a product', () => {
  it.each(['D000123', 'd000123', ' D000123 ', 'D000123\n'])(
    'is the same, however %j arrives from the bar code or the keyboard',
    (typed) => {
      expect(ProductCode.read(typed).value).toBe('D000123');
    },
  );

  it('has no imposed shape: each association has its own codes', () => {
    expect(ProductCode.read('3017620422003').value).toBe('3017620422003');
  });

  it.each(['', '   '])('is never empty: %j', (typed) => {
    expect(() => ProductCode.read(typed)).toThrow(
      expect.objectContaining({ code: 'product-code-required' }),
    );
  });
});
