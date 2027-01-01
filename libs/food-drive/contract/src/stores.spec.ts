import { describe, expect, it } from 'vitest';
import { centerNamesSchema, storesSchema, unansweredStoresSchema } from './index.js';

const address = { street: '12 rue des Lilas', postalCode: '47000', city: 'Agen' };
const store = {
  id: 'store-1',
  name: 'Marché du Centre',
  address,
  centerId: 'north',
  status: 'participates' as const,
  answeredAt: '2027-01-10T10:00:00Z',
  weighings: 0,
  kilograms: 0,
};

describe('store participation contracts', () => {
  it('accepts stores with or without an answer date', () => {
    expect(storesSchema.parse([store])).toHaveLength(1);
    const { answeredAt: _, ...withoutDate } = store;
    expect(storesSchema.parse([{ ...withoutDate, status: 'unanswered' }])).toHaveLength(1);
  });

  it('refuses malformed stores', () => {
    expect(storesSchema.safeParse([{ ...store, status: 'unknown' }]).success).toBe(false);
    expect(storesSchema.safeParse([{ ...store, answeredAt: 'yesterday' }]).success).toBe(false);
    expect(storesSchema.safeParse([{ ...store, weighings: -1 }]).success).toBe(false);
  });

  it('checks unanswered stores and center names', () => {
    expect(
      unansweredStoresSchema.parse([{ id: 'store-2', name: 'Épicerie', address, centerId: 'north' }]),
    ).toHaveLength(1);
    expect(unansweredStoresSchema.safeParse([{ id: '', name: 'Épicerie', address, centerId: 'north' }]).success).toBe(false);
    expect(centerNamesSchema.parse([{ id: 'north', name: 'Centre Nord' }])).toHaveLength(1);
    expect(centerNamesSchema.safeParse([{ id: 'north', name: '' }]).success).toBe(false);
  });
});
