import { DomainError } from '@food-drive/shared-domain';
import type { Reason } from './reason.js';
import type { Signature } from './signature.js';
import type { StoreRemoved } from './store-removed.js';

export type ParticipationStatus = 'participates' | 'declines' | 'unanswered';

/** Something that happened to the store in this food drive. Never erased. */
export type ParticipationEvent = Readonly<
  { by: string; at: string } & (
    | { type: 'answered'; participates: boolean }
    | { type: 'corrected'; participates: boolean; reason: string }
    | { type: 'added'; reason: string }
    | { type: 'removed'; reason: string }
    | { type: 'reassigned'; fromCenterId: string; toCenterId: string }
  )
>;

/** Plain data, the only shape that leaves the domain to be stored. */
export interface StoreParticipationSnapshot {
  foodDriveId: string;
  storeId: string;
  managingCenterId: string;
  history: readonly ParticipationEvent[];
  /** Present once the answer is closed. */
  answerClosed?: boolean;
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
    private isClosed = false,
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
      snapshot.history.map((event) => Object.freeze({ ...event })),
      snapshot.answerClosed,
    );
  }

  /** A new answer replaces the previous one, which stays in the history. */
  answer(participates: boolean, { by, at }: Signature): void {
    if (this.isClosed) {
      throw new DomainError(
        'store-answer-closed',
        `Only the administrator can still change the answer of store "${this.storeId}".`,
      );
    }
    if (this.status === (participates ? 'participates' : 'declines')) {
      return;
    }
    this.record({ type: 'answered', participates, by, at });
  }

  /**
   * The answer was in a list that its center validated. It stays closed for every center, even
   * when the store moves or when the list is opened again. Silence is never closed.
   */
  closeAnswer(): void {
    this.isClosed ||= this.status !== 'unanswered';
  }

  get isAnswerClosed(): boolean {
    return this.isClosed;
  }

  /** The administrator replaces the answer, and says why. */
  correct(participates: boolean, reason: Reason, { by, at }: Signature): void {
    if (this.status === (participates ? 'participates' : 'declines')) {
      return;
    }
    this.record({ type: 'corrected', participates, reason: reason.value, by, at });
  }

  /** The administrator brings the store in after the start, and says why. */
  add(reason: Reason, { by, at }: Signature): void {
    if (this.status === 'participates') {
      throw new DomainError(
        'store-already-participating',
        `Store "${this.storeId}" already participates in this food drive.`,
      );
    }
    this.record({ type: 'added', reason: reason.value, by, at });
  }

  /** The administrator takes the store out after the start, and says why. */
  remove(reason: Reason, { by, at }: Signature): StoreRemoved {
    if (this.status !== 'participates') {
      throw new DomainError(
        'store-not-participating',
        `Store "${this.storeId}" does not participate in this food drive.`,
      );
    }
    this.record({ type: 'removed', reason: reason.value, by, at });
    return { type: 'store-removed', foodDriveId: this.foodDriveId, storeId: this.storeId, at };
  }

  /**
   * Another center takes care of the store, for this food drive only. The store
   * keeps its answer: a new center does not change its decision.
   */
  reassignTo(centerId: string, { by, at }: Signature): void {
    if (centerId === this.currentCenterId) {
      return;
    }
    this.record({
      type: 'reassigned',
      fromCenterId: this.currentCenterId,
      toCenterId: centerId,
      by,
      at,
    });
    this.currentCenterId = centerId;
  }

  /** Frozen for this food drive, even if the store moves later. */
  get managingCenterId(): string {
    return this.currentCenterId;
  }

  /** Silence is not a refusal. */
  get status(): ParticipationStatus {
    const last = this.lastDecision;
    if (!last) {
      return 'unanswered';
    }
    if (last.type === 'added') {
      return 'participates';
    }
    return last.type !== 'removed' && last.participates ? 'participates' : 'declines';
  }

  /** When the present answer was given, by the center or by the administrator. */
  get answeredAt(): string | undefined {
    return this.lastDecision?.at;
  }

  toSnapshot(): StoreParticipationSnapshot {
    return {
      foodDriveId: this.foodDriveId,
      storeId: this.storeId,
      managingCenterId: this.currentCenterId,
      history: [...this.events],
      ...(this.isClosed && { answerClosed: true }),
    };
  }

  /** A store that only moved to another center has still not answered. */
  private get lastDecision() {
    return this.events.findLast((event) => event.type !== 'reassigned');
  }

  /** Events are frozen: nobody can rewrite the past, inside or outside. */
  private record(event: ParticipationEvent): void {
    this.events = [...this.events, Object.freeze(event)];
  }
}
