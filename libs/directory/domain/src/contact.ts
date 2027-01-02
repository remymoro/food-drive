import { DomainError } from '@food-drive/shared-domain';
import { oneLine } from './one-line.js';

const PHONE = /^\+?[0-9 .()-]+$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Nothing typed means that there is none. */
export function phoneFrom(typed: string): string | undefined {
  const phone = oneLine(typed, 'phone', 30);
  const digits = phone.replace(/\D/g, '').length;
  if (phone !== '' && (!PHONE.test(phone) || digits < 6 || digits > 15)) {
    throw new DomainError('phone-invalid', 'A phone number has 6 to 15 digits.');
  }
  return phone || undefined;
}

/** Nothing typed means that there is none. */
export function emailFrom(typed: string): string | undefined {
  const email = oneLine(typed, 'email', 254);
  if (email !== '' && !EMAIL.test(email)) {
    throw new DomainError('email-invalid', 'This is not an e-mail address.');
  }
  return email || undefined;
}
