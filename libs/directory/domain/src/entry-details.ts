import { DomainError } from '@food-drive/shared-domain';
import { Address, type AddressFields } from './address.js';
import { emailFrom, phoneFrom } from './contact.js';
import { oneLine } from './one-line.js';
import { placeKey } from './same-place.js';

/** What the administrator types. An empty phone or e-mail means that there is none. */
export interface EntryDetailsInput extends AddressFields {
  name: string;
  phone: string;
  email: string;
}

export interface EntryDetailsSnapshot {
  name: string;
  /** Missing for a center that was there before the addresses, until somebody edits it. */
  address?: AddressFields;
  phone?: string;
  email?: string;
}

/** Value object: what the directory says of a center or of a store. */
export class EntryDetails {
  private constructor(private readonly details: EntryDetailsSnapshot) {}

  static restore({ name, address, phone, email }: EntryDetailsSnapshot): EntryDetails {
    return new EntryDetails({
      name,
      ...(address && { address: Address.restore(address).toSnapshot() }),
      ...(phone !== undefined && { phone }),
      ...(email !== undefined && { email }),
    });
  }

  static create(input: EntryDetailsInput): EntryDetails {
    const name = oneLine(input.name, 'name', 100);
    if (name === '') {
      throw new DomainError('name-required', 'A name is needed.');
    }
    return EntryDetails.restore({
      name,
      address: Address.create(input).toSnapshot(),
      phone: phoneFrom(input.phone),
      email: emailFrom(input.email),
    });
  }

  /** The same name at the same address, however it was typed. */
  isSamePlaceAs({ details: other }: EntryDetails): boolean {
    const { name, address } = this.details;
    return (
      address !== undefined &&
      other.address !== undefined &&
      placeKey(name, address) === placeKey(other.name, other.address)
    );
  }

  toSnapshot(): EntryDetailsSnapshot {
    const { address } = this.details;
    return { ...this.details, ...(address && { address: { ...address } }) };
  }
}
