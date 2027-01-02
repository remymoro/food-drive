import { describe, expect, it } from 'vitest';
import { Address } from './address.js';

const HALL = { street: '3 place de la Halle', postalCode: '00100', city: 'Ville-Basse' };

describe('an address', () => {
  it('keeps one line for each field, without useless spaces', () => {
    const typed = { street: ' 3 place\n de la  Halle ', postalCode: ' 00100', city: 'Ville-Basse ' };

    expect(Address.create(typed).toSnapshot()).toEqual(HALL);
  });

  it.each(['street', 'postalCode', 'city'])('is refused without its %s', (field) => {
    expect(() => Address.create({ ...HALL, [field]: '  ' })).toThrow(
      expect.objectContaining({ code: 'address-incomplete' }),
    );
  });

  it.each([
    ['street', 200],
    ['postalCode', 20],
    ['city', 100],
  ])('has a %s of at most %i characters', (field, max) => {
    expect(() => Address.create({ ...HALL, [field]: 'a'.repeat(max) })).not.toThrow();
    expect(() => Address.create({ ...HALL, [field]: 'a'.repeat(max + 1) })).toThrow(
      expect.objectContaining({ code: 'address-too-long' }),
    );
  });
});
