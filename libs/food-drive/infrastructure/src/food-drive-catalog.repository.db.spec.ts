import type { FoodDriveCatalogRepository } from '@food-drive/food-drive-application';
import { InMemoryFoodDriveCatalogRepository } from '@food-drive/food-drive-application/testing';
import { FoodDriveCatalog } from '@food-drive/food-drive-domain';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { PrismaFoodDriveCatalogRepository } from './index.js';
import { useFoodDriveDatabase } from './testing/food-drive-database.js';

const test = useFoodDriveDatabase();
const beans = { id: 'beans', code: 'B1', familyId: 'canned' };
const pasta = { id: 'pasta', code: 'P1', familyId: 'canned' };
const catalog = (products = [beans, pasta], foodDriveId = 'drive-2027') =>
  FoodDriveCatalog.freeze({ foodDriveId, products }, new Date('2027-02-05T08:00:00.123Z'));

beforeAll(() =>
  test.current.query(`
    INSERT INTO directory.product_family (id, name) VALUES ('canned', 'Canned');
    INSERT INTO directory.product (id, code, name, product_family_id)
      VALUES ('beans', 'B9', 'Beans', 'canned'), ('pasta', 'P9', 'Pasta', 'canned')`),
);

describe.each([
  ['in memory', () => new InMemoryFoodDriveCatalogRepository()],
  ['in PostgreSQL', () => new PrismaFoodDriveCatalogRepository(test.current.database)],
])('the catalogs of the food drives %s', (_, open) => {
  let catalogs: FoodDriveCatalogRepository;
  beforeEach(() => {
    catalogs = open();
  });

  it('give back the products of each food drive', async () => {
    await catalogs.add(catalog());
    await catalogs.add(catalog([{ ...beans, code: 'B2' }], 'drive-2028'));

    expect((await catalogs.find('drive-2027'))?.toSnapshot()).toEqual(catalog().toSnapshot());
    expect((await catalogs.find('drive-2028'))?.toSnapshot().products).toEqual([
      { ...beans, code: 'B2' },
    ]);
    expect(await catalogs.find('drive-2029')).toBeUndefined();
  });

  it('are never replaced nor completed', async () => {
    await catalogs.add(catalog([beans]));

    await expect(catalogs.add(catalog([pasta]))).rejects.toMatchObject({
      code: 'catalog-already-frozen',
    });
    expect((await catalogs.find('drive-2027'))?.toSnapshot().products).toEqual([beans]);
  });
});

it('keeps in the directory every product and family of a catalog', async () => {
  await new PrismaFoodDriveCatalogRepository(test.current.database).add(catalog());

  await expect(
    test.current.query("DELETE FROM directory.product WHERE id = 'beans'"),
  ).rejects.toMatchObject({ constraint: 'catalog_product_product_id_fkey' });
});
