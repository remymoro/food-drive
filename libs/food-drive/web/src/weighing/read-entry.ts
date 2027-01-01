import { shownKilogramsSchema, type ProductView } from '@food-drive/food-drive-contract';

/** Capitals and the spaces around do not count: a reader of bar codes may send either. */
export function findProduct(products: readonly ProductView[], typed: string): ProductView | undefined {
  const code = typed.trim().toUpperCase();
  return products.find((product) => product.code === code);
}

/** What the scale shows, with a comma or a point. Nothing is guessed from anything else. */
export function readKilograms(typed: string): number | undefined {
  if (!/^\d+([.,]\d+)?$/.test(typed.trim())) {
    return undefined;
  }
  const kilograms = Number(typed.trim().replace(',', '.'));
  return shownKilogramsSchema.safeParse(kilograms).success ? kilograms : undefined;
}
