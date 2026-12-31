import type { Signature } from './signature.js';
import type { WeighingLines, WeighingLineSnapshot } from './weighing-lines.js';

/** Plain data, the only shape that leaves the domain to be stored. */
export interface WeighingSnapshot {
  id: string;
  foodDriveId: string;
  storeId: string;
  centerId: string;
  number: number;
  lines: WeighingLineSnapshot[];
  recordedBy: string;
  recordedAt: string;
}

/**
 * One delivery weighed for one store. Aggregate root. It is recorded already
 * validated: nothing changes it afterwards.
 */
export class Weighing {
  private constructor(private readonly data: WeighingSnapshot) {}

  static record(params: {
    id: string;
    foodDriveId: string;
    storeId: string;
    centerId: string;
    /** 1 for the first weighing of the store in this food drive. */
    number: number;
    lines: WeighingLines;
    signature: Signature;
  }): Weighing {
    const { lines, signature, ...identity } = params;
    return new Weighing({
      ...identity,
      lines: lines.toSnapshot(),
      recordedBy: signature.by,
      recordedAt: signature.at,
    });
  }

  static restore(snapshot: WeighingSnapshot): Weighing {
    return new Weighing(structuredClone(snapshot));
  }

  get id(): string {
    return this.data.id;
  }

  get number(): number {
    return this.data.number;
  }

  toSnapshot(): WeighingSnapshot {
    return structuredClone(this.data);
  }
}
