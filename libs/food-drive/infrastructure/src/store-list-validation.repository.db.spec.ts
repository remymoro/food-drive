import type { StoreListValidationRepository } from '@food-drive/food-drive-application';
import { InMemoryStoreListValidationRepository } from '@food-drive/food-drive-application/testing';
import { Signature } from '@food-drive/food-drive-domain';
import { beforeEach, describe, expect, it } from 'vitest';
import { PrismaStoreListValidationRepository } from './index.js';
import { useFoodDriveDatabase } from './testing/food-drive-database.js';

const test = useFoodDriveDatabase();

const validation = (centerId: string, by = 'manager-1', foodDriveId = 'drive-2027') => ({
  foodDriveId,
  centerId,
  signature: Signature.create(by, new Date('2027-01-20T10:00:00.123Z')),
});

describe.each([
  ['in memory', () => new InMemoryStoreListValidationRepository()],
  ['in PostgreSQL', () => new PrismaStoreListValidationRepository(test.current.database)],
])('the validated lists of stores %s', (_, open) => {
  let validations: StoreListValidationRepository;
  beforeEach(() => {
    validations = open();
  });

  it('gives back the validations of one food drive, with who and when', async () => {
    await validations.save(validation('center-1'));
    await validations.save(validation('center-1', 'manager-1', 'drive-2028'));

    expect(await validations.findByFoodDrive('drive-2027')).toEqual([validation('center-1')]);
  });

  it('keeps the first validation of a center', async () => {
    await validations.save(validation('center-1', 'manager-1'));
    await validations.save(validation('center-1', 'manager-2'));

    expect(await validations.findByFoodDrive('drive-2027')).toEqual([
      validation('center-1', 'manager-1'),
    ]);
  });

  it('forgets the validation of one center, which can then validate again', async () => {
    await validations.save(validation('center-1', 'manager-1'));
    await validations.save(validation('center-2'));
    await validations.save(validation('center-1', 'manager-1', 'drive-2028'));

    await validations.remove('drive-2027', 'center-1');
    await validations.remove('drive-2027', 'center-3');
    expect(await validations.findByFoodDrive('drive-2027')).toEqual([validation('center-2')]);
    expect(await validations.findByFoodDrive('drive-2028')).toHaveLength(1);

    await validations.save(validation('center-1', 'manager-2'));
    expect(await validations.findByFoodDrive('drive-2027')).toContainEqual(
      validation('center-1', 'manager-2'),
    );
  });
});
