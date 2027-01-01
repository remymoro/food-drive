import { BadRequestException } from '@nestjs/common';

/** Whether this is an object with these fields, all of them and nothing else. */
export function hasExactly<Name extends string>(
  value: unknown,
  ...names: Name[]
): value is Record<Name, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return false;
  }
  const fields = Object.keys(value);
  return fields.length === names.length && names.every((name) => fields.includes(name));
}

/** Takes these texts out of a body, and refuses it when one is missing or anything is added. */
export function readTexts<Name extends string>(
  body: unknown,
  ...names: Name[]
): Record<Name, string> {
  if (!hasExactly(body, ...names) || !Object.values(body).every(isText)) {
    throw new BadRequestException();
  }
  return body as Record<Name, string>;
}

/** PostgreSQL cannot keep the character zero. */
export function isText(value: unknown): value is string {
  return typeof value === 'string' && !value.includes('\0');
}
