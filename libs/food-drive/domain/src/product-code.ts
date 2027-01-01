/** Every sign that a bar code can hold, without a space and without a small letter. */
const SIGNS = /^[!-`{-~]+$/;

/**
 * Value object: what identifies a product when weighing. Its shape is free, since each
 * association has its own codes; capitals and the spaces around do not count. The database
 * accepts the very same codes: a test compares the two rules.
 */
export class ProductCode {
  private constructor(readonly value: string) {}

  /**
   * From a reader of bar codes, or from the keyboard. A text that cannot be a code is no
   * error: it only matches no product.
   */
  static parse(typed: string): ProductCode | undefined {
    const value = typed.trim().replace(/[a-z]/g, (letter) => letter.toUpperCase());
    return SIGNS.test(value) ? new ProductCode(value) : undefined;
  }
}
