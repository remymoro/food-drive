import { HttpErrorResponse } from '@angular/common/http';
import type { StoreView, UnansweredStoreView } from '@food-drive/food-drive-contract';

export interface ParticipatingStoreRow {
  id: string;
  name: string;
  address: StoreView['address'];
  centerId: string;
  status: StoreView['status'];
  answeredAt?: string;
  /** Only the administrator can still change it. */
  answerClosed?: boolean;
  /** Cancelled ones are not counted. */
  weighings: number;
}

/**
 * Merges /stores and /unanswered-stores by id: a reassigned store without an answer
 * can appear in both lists, and must be shown only once.
 */
export function mergeStores(
  stores: readonly StoreView[],
  unanswered: readonly UnansweredStoreView[],
): ParticipatingStoreRow[] {
  const byId = new Map<string, ParticipatingStoreRow>();
  for (const store of stores) {
    byId.set(store.id, {
      id: store.id,
      name: store.name,
      address: store.address,
      centerId: store.centerId,
      status: store.status,
      weighings: store.weighings,
      ...(store.answeredAt !== undefined && { answeredAt: store.answeredAt }),
      ...(store.answerClosed && { answerClosed: true }),
    });
  }
  for (const store of unanswered) {
    if (!byId.has(store.id)) {
      byId.set(store.id, {
        id: store.id,
        name: store.name,
        address: store.address,
        centerId: store.centerId,
        status: 'unanswered',
        weighings: 0,
      });
    }
  }
  return [...byId.values()].sort((one, other) =>
    one.name.localeCompare(other.name, 'fr') ||
    one.address.city.localeCompare(other.address.city, 'fr') ||
    one.address.postalCode.localeCompare(other.address.postalCode, 'fr') ||
    one.address.street.localeCompare(other.address.street, 'fr') ||
    (one.id < other.id ? -1 : Number(one.id > other.id)),
  );
}

export function formatAddress({ street, postalCode, city }: StoreView['address']): string {
  return [street, [postalCode, city].filter(Boolean).join(' ')].filter(Boolean).join(', ');
}

export const PARTICIPATION_STATUS_LABEL: Record<StoreView['status'], string> = {
  participates: 'Participe',
  declines: 'Ne participe pas',
  unanswered: 'Sans réponse',
};

export const PARTICIPATION_STATUS_BADGE: Record<StoreView['status'], string> = {
  participates: 'fd-badge fd-badge-ok',
  declines: 'fd-badge fd-badge-neutral',
  unanswered: 'fd-badge fd-badge-warn',
};

export const PARTICIPATION_STATUS_SYMBOL: Record<StoreView['status'], string> = {
  participates: '✓',
  declines: '✕',
  unanswered: '○',
};

const REFUSALS: Record<string, string> = {
  'food-drive-not-in-preparation': 'La collecte n’est plus en préparation. Le recensement est fermé.',
  'food-drive-not-found': 'Cette collecte n’existe plus.',
  'store-not-found': 'Ce magasin n’existe plus.',
  'store-managed-by-another-center': 'Ce magasin est géré par un autre centre pour cette collecte.',
  'store-answer-closed': 'Cette réponse est déjà validée. Pour la changer, demandez à l’administrateur.',
  'store-not-in-center': 'Ce magasin ne dépend pas de votre centre.',
  'center-not-found': 'Ce centre n’est plus actif. Choisissez-en un autre.',
  'store-already-participating': 'Ce magasin participe déjà.',
  'store-not-participating': 'Ce magasin ne participe pas à cette collecte.',
  'store-with-weighing': 'Des dons sont déjà pesés pour ce magasin : il reste dans la collecte.',
  'food-drive-without-store': 'C’est le dernier magasin participant : il ne peut pas être retiré.',
  'food-drive-not-running': 'La collecte n’est pas en cours.',
  'center-entry-completed': 'Ce centre a terminé ses saisies. Il faut d’abord le rouvrir.',
  'store-list-incomplete': 'Un magasin n’a pas encore de réponse. Répondez pour chacun avant de valider.',
  'store-list-closed': 'Votre liste est validée. Pour changer une réponse, demandez à l’administrateur.',
  'store-list-already-validated': 'Votre liste de magasins est déjà validée.',
  'reason-required': 'Écrivez la raison.',
  'reason-too-long': 'La raison est trop longue.',
  'not-allowed': 'Vous n’êtes pas autorisé à effectuer cette action.',
  'request-invalid': 'Vérifiez les informations saisies.',
};

export function explainParticipationRefusal(error: unknown, fallbackAction: string): string {
  if (error instanceof HttpErrorResponse && REFUSALS[error.error?.code]) {
    return REFUSALS[error.error.code];
  }
  if (error instanceof HttpErrorResponse && error.status >= 400 && error.status < 500 && error.status !== 408) {
    return `${fallbackAction} a été refusée par le serveur.`;
  }
  return `${fallbackAction} n’a pas pu être confirmée. Vérifiez la liste avant de réessayer.`;
}
