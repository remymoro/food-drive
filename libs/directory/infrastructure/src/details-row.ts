import type { EntryDetailsSnapshot } from '@food-drive/directory-domain';

/** What the table of the centers and the one of the stores both hold. */
interface DetailsRow {
  name: string;
  street: string | null;
  postalCode: string | null;
  city: string | null;
  phone: string | null;
  email: string | null;
}

export function toDetails(row: DetailsRow): EntryDetailsSnapshot {
  const { name, street, postalCode, city, phone, email } = row;
  return {
    name,
    ...(street !== null && postalCode !== null && city !== null && {
      address: { street, postalCode, city },
    }),
    ...(phone !== null && { phone }),
    ...(email !== null && { email }),
  };
}

/** What is missing is written as empty: it would otherwise keep its old value. */
export function toContacts({ phone, email }: EntryDetailsSnapshot) {
  return { phone: phone ?? null, email: email ?? null };
}
