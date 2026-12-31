import { DomainError } from '@food-drive/shared-domain';
import { Signature } from './signature.js';

export type StoreParticipation = 'participates' | 'declines' | 'unanswered';

export interface StoreAnswerSnapshot {
  storeId: string;
  participates: boolean;
  signature: { by: string; at: string };
}

/** Plain data, the only shape that leaves the domain to be stored. */
export interface CenterStoreListSnapshot {
  foodDriveId: string;
  centerId: string;
  answers: StoreAnswerSnapshot[];
  /** Who validated the list, and when. Null while the center has not done it. */
  validation: { by: string; at: string } | null;
}

interface StoreAnswer {
  participates: boolean;
  signature: Signature;
}

/**
 * What the stores of one center answered for one food drive. Aggregate root.
 * A store that is not in the list has not answered: silence is not a refusal.
 */
export class CenterStoreList {
  private constructor(
    readonly foodDriveId: string,
    readonly centerId: string,
    private readonly answers: Map<string, StoreAnswer>,
    private validation: Signature | null,
  ) {}

  static empty(foodDriveId: string, centerId: string): CenterStoreList {
    return new CenterStoreList(foodDriveId, centerId, new Map(), null);
  }

  static restore(snapshot: CenterStoreListSnapshot): CenterStoreList {
    const answers = snapshot.answers.map(({ storeId, participates, signature }) => {
      return [storeId, { participates, signature: Signature.restore(signature) }] as const;
    });
    return new CenterStoreList(
      snapshot.foodDriveId,
      snapshot.centerId,
      new Map(answers),
      snapshot.validation && Signature.restore(snapshot.validation),
    );
  }

  declare(storeId: string, participates: boolean, signature: Signature): void {
    if (this.answers.has(storeId)) {
      throw new DomainError('store-already-answered', `Store "${storeId}" has already answered.`);
    }
    this.answers.set(storeId, { participates, signature });
  }

  /**
   * The center says that its list is ready. Silent stores do not prevent it,
   * and a store can still answer afterwards.
   */
  validate(signature: Signature): void {
    if (this.validation) {
      throw new DomainError('store-list-already-validated', 'This list is already validated.');
    }
    this.validation = signature;
  }

  get isValidated(): boolean {
    return this.validation !== null;
  }

  participationOf(storeId: string): StoreParticipation {
    const answer = this.answers.get(storeId);
    if (!answer) {
      return 'unanswered';
    }
    return answer.participates ? 'participates' : 'declines';
  }

  toSnapshot(): CenterStoreListSnapshot {
    return {
      foodDriveId: this.foodDriveId,
      centerId: this.centerId,
      answers: [...this.answers].map(([storeId, { participates, signature }]) => ({
        storeId,
        participates,
        signature: { by: signature.by, at: signature.at },
      })),
      validation: this.validation && { by: this.validation.by, at: this.validation.at },
    };
  }
}
