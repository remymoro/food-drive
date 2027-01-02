import { DomainError } from '@food-drive/shared-domain';
import { oneLine } from './one-line.js';

export interface AddressFields {
  street: string;
  postalCode: string;
  city: string;
}

/** Value object: where a center or a store is. Each country has its own postal codes. */
export class Address {
  private constructor(private readonly fields: AddressFields) {}

  /** For an address that was already accepted: the rules are not replayed. */
  static restore(fields: AddressFields): Address {
    return new Address({ ...fields });
  }

  static create({ street, postalCode, city }: AddressFields): Address {
    const fields = {
      street: oneLine(street, 'address', 200),
      postalCode: oneLine(postalCode, 'address', 20),
      city: oneLine(city, 'address', 100),
    };
    if (Object.values(fields).includes('')) {
      throw new DomainError('address-incomplete', 'A street, a postal code and a city are needed.');
    }
    return new Address(fields);
  }

  toSnapshot(): AddressFields {
    return { ...this.fields };
  }
}
