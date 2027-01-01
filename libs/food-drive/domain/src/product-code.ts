import { DomainError } from '@food-drive/shared-domain';

/**
 * Value object: what identifies a product when weighing. Its shape is free, since each
 * association has its own codes; capitals and the spaces around do not count.
 */
export class ProductCode {
  private constructor(readonly value: string) {}

  /** From a reader of bar codes, or from the keyboard. */
  static read(typed: string): ProductCode {
    const value = typed.trim().toUpperCase();
    if (value === '') {
      throw new DomainError('product-code-required', 'A product has a code.');
    }
    return new ProductCode(value);
  }
}
