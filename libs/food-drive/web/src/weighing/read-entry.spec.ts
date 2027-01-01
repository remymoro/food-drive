import { describe, expect, it } from 'vitest';
import { findProduct, readKilograms } from './read-entry.js';

const rice = { id: 'rice', code: 'D000214', name: 'Riz long', productFamilyId: 'grains' };

describe('what is scanned or typed', () => {
  it.each(['D000214', 'd000214', ' D000214 '])('finds the product of "%s"', (typed) => {
    expect(findProduct([rice], typed)).toBe(rice);
  });
  it.each(['', 'D00021', 'D0002145', 'Dàààéè'])('finds no product for "%s"', (typed) => {
    expect(findProduct([rice], typed)).toBeUndefined();
  });
  it.each([['12', 12], ['12,3', 12.3], ['12.3', 12.3], [' 2000 ', 2000], ['0,2', 0.2]])('reads %s kg', (typed, kilograms) => {
    expect(readKilograms(typed)).toBe(kilograms);
  });
  it.each(['', '0', '-3', '2000,1', '12 kg', '1,2,3', 'D000214', '3017620422003', '1e3'])('refuses "%s" as a weight', (typed) => {
    expect(readKilograms(typed)).toBeUndefined();
  });
});
