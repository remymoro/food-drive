import { DomainError } from '@food-drive/shared-domain';
import type { CenterCompleted, CenterReopened } from './center-events.js';
import type { Reason } from './reason.js';
import type { Signature } from './signature.js';

/** Something that happened to the entries of a center. Never erased. */
export type CenterProgressEvent = Readonly<
  { by: string; at: string } & (
    | { type: 'completed'; reason?: string }
    | { type: 'completion-forced' }
    | { type: 'reopened'; reason: string }
  )
>;

/** Plain data, the only shape that leaves the domain to be stored. */
export interface CenterProgressSnapshot {
  foodDriveId: string;
  centerId: string;
  history: readonly CenterProgressEvent[];
}

/** Where a center stands in the entries of one food drive. Aggregate root. */
export class CenterProgress {
  private constructor(
    readonly foodDriveId: string,
    readonly centerId: string,
    private events: readonly CenterProgressEvent[],
  ) {}

  static open(foodDriveId: string, centerId: string): CenterProgress {
    return new CenterProgress(foodDriveId, centerId, []);
  }

  static restore(snapshot: CenterProgressSnapshot): CenterProgress {
    return new CenterProgress(
      snapshot.foodDriveId,
      snapshot.centerId,
      snapshot.history.map((event) => Object.freeze({ ...event })),
    );
  }

  /** A center that weighed nothing says why. */
  complete(
    { hasWeighed, reason }: { hasWeighed: boolean; reason: Reason | undefined },
    { by, at }: Signature,
  ): CenterCompleted {
    this.assertNotCompleted();
    if (!hasWeighed && !reason) {
      throw new DomainError('reason-required', 'Say why this center has nothing to weigh.');
    }
    this.record({ type: 'completed', ...(reason && { reason: reason.value }), by, at });
    return this.event('center-completed', at);
  }

  /** The administrator ends the entries of a center that did not do it itself. */
  forceCompletion({ by, at }: Signature): CenterCompleted {
    this.assertNotCompleted();
    this.record({ type: 'completion-forced', by, at });
    return this.event('center-completed', at);
  }

  /**
   * The administrator lets a center weigh again, and says why. The center was
   * done, or the entries of the food drive closed before it said so.
   */
  reopen(
    { entriesClosed }: { entriesClosed: boolean },
    reason: Reason,
    { by, at }: Signature,
  ): CenterReopened {
    if (this.isReopened || (!this.isCompleted && !entriesClosed)) {
      throw new DomainError(
        'center-entry-open',
        `Center "${this.centerId}" can already weigh.`,
      );
    }
    this.record({ type: 'reopened', reason: reason.value, by, at });
    return this.event('center-reopened', at);
  }

  assertCanWeigh(): void {
    if (this.isCompleted) {
      throw new DomainError(
        'center-entry-completed',
        `Center "${this.centerId}" declared its entries done.`,
      );
    }
  }

  get isCompleted(): boolean {
    const last = this.events.at(-1)?.type;
    return last === 'completed' || last === 'completion-forced';
  }

  get isReopened(): boolean {
    return this.events.at(-1)?.type === 'reopened';
  }

  toSnapshot(): CenterProgressSnapshot {
    return { foodDriveId: this.foodDriveId, centerId: this.centerId, history: [...this.events] };
  }

  private assertNotCompleted(): void {
    if (this.isCompleted) {
      throw new DomainError(
        'center-already-completed',
        `The entries of center "${this.centerId}" are already done.`,
      );
    }
  }

  private event<Type extends string>(type: Type, at: string) {
    return { type, foodDriveId: this.foodDriveId, centerId: this.centerId, at };
  }

  private record(event: CenterProgressEvent): void {
    this.events = [...this.events, Object.freeze(event)];
  }
}
