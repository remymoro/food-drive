import type { Center } from '@food-drive/directory-domain';

export interface CenterRepository {
  /** In the order of their names. */
  findAll(): Promise<Center[]>;
  findById(id: string): Promise<Center | undefined>;
  save(center: Center): Promise<void>;
}
