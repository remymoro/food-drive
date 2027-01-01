import { describe, expect, it } from 'vitest';
import { formatAddress, mergeStores } from './merge-stores.js';

const address = { street: '12 rue des Lilas', postalCode: '47000', city: 'Agen' };

describe('mergeStores', () => {
  it('deduplicates a reassigned unanswered store present in both lists', () => {
    const fromStores = {
      id: 'store-1',
      name: 'Marché du Centre',
      address,
      centerId: 'south',
      status: 'unanswered' as const,
      weighings: 0,
      kilograms: 0,
    };
    const fromUnanswered = {
      id: 'store-1',
      name: 'Marché du Centre',
      address,
      centerId: 'south',
    };
    const extraUnanswered = {
      id: 'store-2',
      name: 'Épicerie',
      address,
      centerId: 'north',
    };

    const merged = mergeStores([fromStores], [fromUnanswered, extraUnanswered]);

    expect(merged).toHaveLength(2);
    expect(merged.map((store) => store.id)).toEqual(['store-1', 'store-2']);
    expect(merged[0]).toMatchObject({ id: 'store-1', centerId: 'south', status: 'unanswered' });
    expect(merged[1]).toMatchObject({ id: 'store-2', centerId: 'north', status: 'unanswered' });
  });

  it('formats a complete or partial address', () => {
    expect(formatAddress(address)).toBe('12 rue des Lilas, 47000 Agen');
    expect(formatAddress({ street: 'Rue Neuve', postalCode: '', city: '' })).toBe('Rue Neuve');
  });
});
