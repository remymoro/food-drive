import { describe, expect, it } from 'vitest';
import { toContacts, toDetails } from './details-row.js';

const EMPTY = { street: null, postalCode: null, city: null, phone: null, email: null };

describe('the details of an entry, in a row', () => {
  it('leave out what the database does not know', () => {
    expect(toDetails({ name: 'Old', ...EMPTY })).toEqual({ name: 'Old' });
  });

  it('keep an address that was migrated without its city', () => {
    const row = { ...EMPTY, name: 'Old', street: 'To complete', postalCode: '', city: '' };

    expect(toDetails(row)).toEqual({
      name: 'Old',
      address: { street: 'To complete', postalCode: '', city: '' },
    });
  });

  it('write an absent contact as empty, so that the old one goes away', () => {
    expect(toContacts({ name: 'Old', phone: '01 23 45 67 89' })).toEqual({
      phone: '01 23 45 67 89',
      email: null,
    });
  });
});
