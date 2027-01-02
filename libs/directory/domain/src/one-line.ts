import { DomainError } from '@food-drive/shared-domain';

/** A text that holds on one line, without useless spaces. */
export function oneLine(typed: string, field: string, maxLength: number): string {
  const value = typed.trim().replace(/\s+/g, ' ');
  if (value.length > maxLength) {
    throw new DomainError(`${field}-too-long`, `At most ${maxLength} characters: ${field}.`);
  }
  return value;
}
