import type { Centers } from '../centers.js';

export class InMemoryCenters implements Centers {
  constructor(private readonly ids: string[]) {}

  async exists(centerId: string): Promise<boolean> {
    return this.ids.includes(centerId);
  }
}
