import { FoodDrive } from '@food-drive/food-drive-domain';
import { createTestDatabase, type TestDatabase } from '@food-drive/shared-infrastructure/testing';
import { afterAll, beforeAll, beforeEach } from 'vitest';
import { PrismaFoodDriveRepository } from '../prisma-food-drive.repository.js';

/** As if each food drive of the database had started with the products of the directory. */
export async function freezeCatalogs({ query }: Pick<TestDatabase, 'query'>): Promise<void> {
  await query(`
    INSERT INTO food_drive.food_drive_catalog
      SELECT id, '2027-02-05T08:00:00Z' FROM food_drive.food_drive;
    INSERT INTO food_drive.catalog_product (food_drive_id, product_id, code, product_family_id)
      SELECT food_drive_id, id, code, product_family_id
      FROM food_drive.food_drive_catalog, directory.product`);
}

/**
 * One database for the tests of a file. Before each test it only holds two food
 * drives: drive-2027 and drive-2028.
 */
export function useFoodDriveDatabase(): { current: TestDatabase } {
  const test = {} as { current: TestDatabase };
  beforeAll(async () => {
    test.current = await createTestDatabase();
  });
  beforeEach(async () => {
    await test.current.query('TRUNCATE food_drive.food_drive CASCADE');
    const foodDrives = new PrismaFoodDriveRepository(test.current.database);
    for (const year of [2027, 2028]) {
      await foodDrives.save(
        FoodDrive.restore({
          id: `drive-${year}`,
          name: `Collecte ${year}`,
          startDay: `${year}-02-05`,
          endDay: `${year}-03-15`,
          status: 'running',
        }),
      );
    }
  });
  afterAll(() => test.current.drop());
  return test;
}
