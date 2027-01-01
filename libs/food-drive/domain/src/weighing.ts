import { DomainError } from '@food-drive/shared-domain';
import type { Reason } from './reason.js';
import type { Signature } from './signature.js';
import type { WeighingLines, WeighingLineSnapshot } from './weighing-lines.js';
import { Weight } from './weight.js';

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
  /** Present once cancelled: the weighing stays visible but no longer counts. */
  cancellation?: { reason: string; by: string; at: string };
}

/**
 * One delivery weighed for one store. Aggregate root. It is recorded already
 * validated: afterwards it can only be cancelled, never edited.
 */
export class Weighing {
  private constructor(private data: WeighingSnapshot) {}

  static record(params: {
    /** Given by the screen, so that a weighing sent twice is recognised. */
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
    if (identity.id.trim() === '') {
      throw new DomainError('weighing-id-required', 'A weighing needs an id.');
    }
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

  /** The same weighing sent again is fine. The same id for something else is not. */
  assertSameAs(params: {
    foodDriveId: string;
    storeId: string;
    centerId: string;
    lines: readonly { productId: string; kilograms: number }[];
  }): void {
    const isSame =
      this.data.foodDriveId === params.foodDriveId &&
      this.data.storeId === params.storeId &&
      this.data.centerId === params.centerId &&
      haveSameLines(this.data.lines, params.lines.map(rounded));
    if (!isSame) {
      throw new DomainError(
        'weighing-already-recorded',
        'Another weighing was already recorded with this id.',
      );
    }
  }

  cancel(reason: Reason, { by, at }: Signature): void {
    if (this.data.cancellation) {
      throw new DomainError('weighing-already-cancelled', 'This weighing is already cancelled.');
    }
    this.data = { ...this.data, cancellation: { reason: reason.value, by, at } };
  }

  get foodDriveId(): string {
    return this.data.foodDriveId;
  }

  get centerId(): string {
    return this.data.centerId;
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

/** What the screen sends of a line: its code and its family are not for the screen to say. */
type SentLine = Pick<WeighingLineSnapshot, 'productId' | 'kilograms'>;

function rounded({ productId, kilograms }: SentLine): SentLine {
  return { productId, kilograms: Weight.fromKilograms(kilograms).kilograms };
}

/** The order of the lines does not matter. A repeated line counts each time. */
function haveSameLines(one: readonly SentLine[], other: readonly SentLine[]): boolean {
  const [left, right] = [one.toSorted(byProductThenWeight), other.toSorted(byProductThenWeight)];
  return (
    left.length === right.length &&
    left.every((line, index) => {
      const match = right[index];
      return match !== undefined && byProductThenWeight(line, match) === 0;
    })
  );
}

function byProductThenWeight(a: SentLine, b: SentLine): number {
  if (a.productId !== b.productId) {
    return a.productId < b.productId ? -1 : 1;
  }
  return a.kilograms - b.kilograms;
}
