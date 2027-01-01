import { describe, expect, it } from 'vitest';
import { possibleActionsSchema, productsBeforeStartSchema } from './index.js';

describe('what the start screen reads', () => {
  it('keeps the reason of a start that is not possible yet, even one it does not know', () => {
    const actions = { foodDrive: ['edit'], centers: [] };
    expect(possibleActionsSchema.parse(actions).startRefusal).toBeUndefined();
    expect(possibleActionsSchema.parse({ ...actions, startRefusal: 'some-new-code' }).startRefusal).toBe('some-new-code');
    expect(possibleActionsSchema.safeParse({ ...actions, startRefusal: '' }).success).toBe(false);
  });

  it('refuses a product that nobody could recognise in the list', () => {
    const product = { id: 'rice', code: 'D000214', name: 'Riz long', productFamilyId: 'grains' };
    expect(productsBeforeStartSchema.parse([product])).toEqual([product]);
    expect(productsBeforeStartSchema.safeParse([{ ...product, code: '' }]).success).toBe(false);
    expect(productsBeforeStartSchema.safeParse([{ ...product, name: '' }]).success).toBe(false);
  });
});
