import { getFoodDrive } from '../get-food-drive.js';
import type { Directory } from '../ports/directory.js';
import type { ProductView } from '../ports/food-drive-reader.js';
import type { FoodDriveRepository } from '../ports/food-drive.repository.js';

/**
 * For the administrator: the products that the start would freeze, read from the same place.
 * It is only to look at. Nothing asks for it before the start, and an empty list is fine here.
 */
export class ListProductsBeforeStart {
  constructor(
    private readonly foodDrives: FoodDriveRepository,
    private readonly directory: Directory,
  ) {}

  /** By code, like the products of a food drive that started. */
  async execute(foodDriveId: string): Promise<ProductView[]> {
    const foodDrive = await getFoodDrive(this.foodDrives, foodDriveId);
    foodDrive.assertInPreparation();
    const products = await this.directory.products();
    return products
      .map(({ id, code, name, familyId }) => ({ id, code, name, productFamilyId: familyId }))
      .sort((one, other) => (one.code < other.code ? -1 : 1));
  }
}
