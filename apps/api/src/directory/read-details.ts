import type { EntryDetailsInput } from '@food-drive/directory-domain';
import { readTexts } from '../read-texts.js';

/** Every detail is there, even empty: a forgotten phone must not erase the one that is kept. */
export function readDetails(body: unknown): EntryDetailsInput {
  return readTexts(body, 'name', 'street', 'postalCode', 'city', 'phone', 'email');
}
