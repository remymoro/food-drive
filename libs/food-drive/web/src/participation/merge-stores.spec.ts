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
    expect(merged.map((store) => store.id)).toEqual(['store-2', 'store-1']);
    expect(merged[1]).toMatchObject({ id: 'store-1', centerId: 'south', status: 'unanswered' });
    expect(merged[0]).toMatchObject({ id: 'store-2', centerId: 'north', status: 'unanswered' });
  });

  it('keeps the same order when the last unanswered store answers, including address and id ties', () => {
    const row = (id: string, name: string, city: string, postalCode: string, street: string) => ({
      id, name, centerId: 'north', address: { city, postalCode, street },
    });
    const first = row('a', 'Alimentation', 'Agen', '47000', 'Rue Z');
    const second = row('b', 'Marché', 'Agen', '47000', 'Rue A');
    const third = row('c', 'Marché', 'Agen', '47000', 'Rue A');
    const fourth = row('d', 'Marché', 'Agen', '47000', 'Rue Z');
    const fifth = row('e', 'Marché', 'Agen', '47001', 'Rue A');
    const last = row('f', 'Marché', 'Bordeaux', '33000', 'Rue A');
    const pending = [last, fourth, third, fifth, second, first];
    const expected = ['a', 'b', 'c', 'd', 'e', 'f'];
    expect(mergeStores([], pending).map((store) => store.id)).toEqual(expected);
    expect(mergeStores(
      [{ ...last, status: 'participates', weighings: 0, kilograms: 0 }],
      pending.filter((store) => store.id !== last.id),
    ).map((store) => store.id)).toEqual(expected);
  });

  it('formats a complete or partial address', () => {
    expect(formatAddress(address)).toBe('12 rue des Lilas, 47000 Agen');
    expect(formatAddress({ street: 'Rue Neuve', postalCode: '', city: '' })).toBe('Rue Neuve');
  });
});
