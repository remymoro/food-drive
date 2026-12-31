/**
 * A business rule said no. The code is stable: the API and the screens rely on
 * it. The message is for developers and may change.
 */
export class DomainError extends Error {
  override readonly name = 'DomainError';

  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}
