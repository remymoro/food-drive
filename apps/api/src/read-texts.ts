import { BadRequestException } from '@nestjs/common';

/** Takes these texts out of a body, and refuses it when one is missing or anything is added. */
export function readTexts<Name extends string>(
  body: unknown,
  ...names: Name[]
): Record<Name, string> {
  const fields = typeof body === 'object' && body !== null ? Object.entries(body) : [];
  const isExpected = ([name, value]: [string, unknown]) =>
    (names as string[]).includes(name) && typeof value === 'string';
  if (fields.length !== names.length || !fields.every(isExpected)) {
    throw new BadRequestException();
  }
  return Object.fromEntries(fields) as Record<Name, string>;
}
