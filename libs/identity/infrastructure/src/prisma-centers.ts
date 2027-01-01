import type { Centers } from '@food-drive/identity-application';
import { connectionOf, type Database } from '@food-drive/shared-infrastructure';

/** Reads the directory, and only whether a center is there. */
export class PrismaCenters implements Centers {
  constructor(private readonly database: Database) {}

  async exists(centerId: string): Promise<boolean> {
    return (await connectionOf(this.database).center.count({ where: { id: centerId } })) > 0;
  }
}
