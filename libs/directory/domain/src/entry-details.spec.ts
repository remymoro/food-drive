import { describe, expect, it } from 'vitest';
import { EntryDetails } from './entry-details.js';

const MARKET = {
  name: 'Épicerie des Halles',
  street: '18 avenue du Four',
  postalCode: '00100',
  city: 'Ville-Basse',
  phone: '',
  email: '',
};
const market = EntryDetails.create(MARKET);

describe('the details of an entry', () => {
  it.each(['', '   '])('need a name: « %s » is refused', (name) => {
    expect(() => EntryDetails.create({ ...MARKET, name })).toThrow(
      expect.objectContaining({ code: 'name-required' }),
    );
  });

  it('have a name of at most 100 characters', () => {
    expect(() => EntryDetails.create({ ...MARKET, name: 'a'.repeat(100) })).not.toThrow();
    expect(() => EntryDetails.create({ ...MARKET, name: 'a'.repeat(101) })).toThrow(
      expect.objectContaining({ code: 'name-too-long' }),
    );
  });
});

describe('the same place', () => {
  it.each([
    ['capitals and accents', { name: 'EPICERIE DES HALLES' }],
    ['hyphens and spaces', { name: 'Épicerie-des  Halles', city: 'VILLE BASSE' }],
    ['a comma', { street: '18, avenue du Four' }],
    ['a shortened street', { street: '18 av. du Four' }],
    ['the contacts', { phone: '01 23 45 67 89', email: 'market@example.org' }],
  ])('is known whatever %s', (_, change) => {
    expect(EntryDetails.create({ ...MARKET, ...change }).isSamePlaceAs(market)).toBe(true);
  });

  it.each([
    ['name', { name: 'Épicerie du Pont' }],
    ['number in the street', { street: '19 avenue du Four' }],
    ['kind of street', { street: '18 rue du Four' }],
    ['postal code', { postalCode: '00200' }],
    ['city', { city: 'Ville-Haute' }],
  ])('has the same %s', (_, change) => {
    expect(EntryDetails.create({ ...MARKET, ...change }).isSamePlaceAs(market)).toBe(false);
  });

  it('is known whatever the way a saint is shortened', () => {
    const inFull = { name: 'Halle Saint-Jean', street: '5 rue Sainte-Anne', city: 'Port-Sainte-Marie' };
    const short = { name: 'Halle St Jean', street: '5 rue Ste Anne', city: 'PORT STE MARIE' };
    const one = EntryDetails.create({ ...MARKET, ...inFull });

    expect(EntryDetails.create({ ...MARKET, ...short }).isSamePlaceAs(one)).toBe(true);
    // Only the whole word: this one is another street.
    const other = { ...short, street: '5 rue Stanne' };
    expect(EntryDetails.create({ ...MARKET, ...other }).isSamePlaceAs(one)).toBe(false);
  });

  it('is unknown without an address', () => {
    const old = EntryDetails.restore({ name: MARKET.name });

    expect(old.isSamePlaceAs(EntryDetails.restore({ name: MARKET.name }))).toBe(false);
    expect(old.isSamePlaceAs(market)).toBe(false);
  });
});
