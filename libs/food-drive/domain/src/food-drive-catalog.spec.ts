import { describe, expect, it } from 'vitest';
import { FoodDriveCatalog } from './index.js';

const now = new Date('2027-02-05T08:00:00Z');
const beans = { id: 'beans', code: 'B1', familyId: 'canned' };

describe('the catalog of a food drive', () => {
  it('keeps the products of the day it was frozen', () => {
    const products = [{ ...beans }];
    const catalog = FoodDriveCatalog.freeze({ foodDriveId: 'drive-2027', products }, now);

    products[0]!.familyId = 'vegetables';
    products.push({ id: 'pasta', code: 'P1', familyId: 'starches' });
    catalog.toSnapshot().products.pop();

    expect(catalog.toSnapshot()).toEqual({
      foodDriveId: 'drive-2027',
      frozenAt: '2027-02-05T08:00:00.000Z',
      products: [beans],
    });
  });

  it('is never empty: nothing could be weighed, and nothing can be added', () => {
    expect(() => FoodDriveCatalog.freeze({ foodDriveId: 'drive-2027', products: [] }, now)).toThrow(
      expect.objectContaining({ code: 'food-drive-without-product' }),
    );
  });
});
