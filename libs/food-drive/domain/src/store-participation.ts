import { DomainError } from '@food-drive/shared-domain';
import type { Signature } from './signature.js';

export type ParticipationStatus = 'participates' | 'declines' | 'unanswered';

/** Something that happened to the store in this food drive. Never erased. */
export type ParticipationEvent = { by: string; at: string } & (
  | { type: 'answered'; participates: boolean }
  | { type: 'reassigned'; fromCenterId: string; toCenterId: string }
);

/** Plain data, the only shape that leaves the domain to be stored. */
export interface StoreParticipationSnapshot {
  foodDriveId: string;
  storeId: string;
  managingCenterId: string;
  history: readonly ParticipationEvent[];
}

/**
 * One store in one food drive: who manages it, and what it answered. Aggregate
 * root. Each store has its own, so two answers never touch the same object.
 */
export class StoreParticipation {
  private constructor(
    readonly foodDriveId: string,
    readonly storeId: string,
    private currentCenterId: string,
    private events: readonly ParticipationEvent[],
  ) {}

  /** The store enters the food drive with its center. It has not answered yet. */
  static open(params: {
    foodDriveId: string;
    storeId: string;
    managingCenterId: string;
  }): StoreParticipation {
    return new StoreParticipation(params.foodDriveId, params.storeId, params.managingCenterId, []);
  }

  static restore(snapshot: StoreParticipationSnapshot): StoreParticipation {
    return new StoreParticipation(
      snapshot.foodDriveId,
      snapshot.storeId,
      snapshot.managingCenterId,
      snapshot.history,
    );
  }

  answer(participates: boolean, { by, at }: Signature): void {
    if (this.status !== 'unanswered') {
      throw new DomainError(
        'store-already-answered',
        `Store "${this.storeId}" has already answered.`,
      );
    }
    this.events = [...this.events, { type: 'answered', participates, by, at }];
  }

  /**
   * Another center takes care of the store, for this food drive only. The store
   * keeps its answer: a new center does not change its decision.
   */
  reassignTo(centerId: string, { by, at }: Signature): void {
    if (centerId === this.currentCenterId) {
      return;
    }
    this.events = [
      ...this.events,
      { type: 'reassigned', fromCenterId: this.currentCenterId, toCenterId: centerId, by, at },
    ];
    this.currentCenterId = centerId;
  }

  /** Frozen for this food drive, even if the store moves later. */
  get managingCenterId(): string {
    return this.currentCenterId;
  }

  /** Silence is not a refusal. */
  get status(): ParticipationStatus {
    const answer = this.events.findLast((event) => event.type === 'answered');
    if (!answer) {
      return 'unanswered';
    }
    return answer.participates ? 'participates' : 'declines';
  }

  toSnapshot(): StoreParticipationSnapshot {
    return {
      foodDriveId: this.foodDriveId,
      storeId: this.storeId,
      managingCenterId: this.currentCenterId,
      history: this.events,
    };
  }
}
