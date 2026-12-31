import { DomainError } from '@food-drive/shared-domain';
import { Signature } from './signature.js';

export type ParticipationStatus = 'participates' | 'declines' | 'unanswered';

/** Plain data, the only shape that leaves the domain to be stored. */
export interface StoreParticipationSnapshot {
  foodDriveId: string;
  storeId: string;
  managingCenterId: string;
  answer: { participates: boolean; by: string; at: string } | null;
}

interface Answer {
  participates: boolean;
  signature: Signature;
}

/**
 * One store in one food drive: who manages it, and what it answered. Aggregate
 * root. Each store has its own, so two answers never touch the same object.
 */
export class StoreParticipation {
  private constructor(
    readonly foodDriveId: string,
    readonly storeId: string,
    /** Frozen for this food drive, even if the store moves later. */
    readonly managingCenterId: string,
    private currentAnswer: Answer | null,
  ) {}

  /** The store enters the food drive with its center. It has not answered yet. */
  static open(params: {
    foodDriveId: string;
    storeId: string;
    managingCenterId: string;
  }): StoreParticipation {
    return new StoreParticipation(params.foodDriveId, params.storeId, params.managingCenterId, null);
  }

  static restore(snapshot: StoreParticipationSnapshot): StoreParticipation {
    const { answer } = snapshot;
    return new StoreParticipation(
      snapshot.foodDriveId,
      snapshot.storeId,
      snapshot.managingCenterId,
      answer && { participates: answer.participates, signature: Signature.restore(answer) },
    );
  }

  answer(participates: boolean, signature: Signature): void {
    if (this.currentAnswer) {
      throw new DomainError(
        'store-already-answered',
        `Store "${this.storeId}" has already answered.`,
      );
    }
    this.currentAnswer = { participates, signature };
  }

  /** Silence is not a refusal. */
  get status(): ParticipationStatus {
    if (!this.currentAnswer) {
      return 'unanswered';
    }
    return this.currentAnswer.participates ? 'participates' : 'declines';
  }

  toSnapshot(): StoreParticipationSnapshot {
    const answer = this.currentAnswer;
    return {
      foodDriveId: this.foodDriveId,
      storeId: this.storeId,
      managingCenterId: this.managingCenterId,
      answer: answer && {
        participates: answer.participates,
        by: answer.signature.by,
        at: answer.signature.at,
      },
    };
  }
}
