import { HttpErrorResponse } from '@angular/common/http';

const REFUSALS: Record<string, string> = {
  'food-drive-not-running': 'La collecte n’est pas en cours.',
  'food-drive-entry-closed': 'La saisie est terminée. Seul l’administrateur peut la rouvrir.',
  'center-entry-completed': 'Votre centre a terminé ses saisies. Seul l’administrateur peut les rouvrir.',
  'store-not-participating': 'Ce magasin ne participe plus à la collecte.',
  'store-managed-by-another-center': 'Ce magasin est confié à un autre centre pour cette collecte.',
  'product-not-found': 'Un produit de ce lot n’est pas dans la liste de la collecte.',
  'weight-out-of-range': 'Un poids doit être au-dessus de 0 et de 2 000 kg au plus.',
  'weighing-already-cancelled': 'Ce passage est déjà annulé.',
  'weighing-not-found': 'Ce passage n’existe plus.',
  'reason-required': 'Écrivez ce qui s’est passé.',
  'not-allowed': 'Vous n’êtes pas autorisé à faire cette action.',
};

/**
 * The server said no: nothing was kept. Anything else (no network, no answer in time, a crash)
 * leaves a doubt: it may have been kept.
 */
export function isRefused(error: unknown): boolean {
  return error instanceof HttpErrorResponse && error.status >= 400 && error.status < 500 && error.status !== 408;
}

/** The server looks for the weighing first: these codes only come when it has not found it. */
const NOT_RECORDED = [
  'food-drive-not-running',
  'food-drive-entry-closed',
  'center-entry-completed',
  'store-not-participating',
  'store-managed-by-another-center',
  'product-not-found',
  'weight-out-of-range',
];

/**
 * Whether the refusal ends the doubt of a lot that was sent before. A session that is over, for
 * instance, says nothing of it: the first time, the server may have kept it.
 */
export function endsDoubt(error: unknown): boolean {
  return NOT_RECORDED.includes(codeOf(error) ?? '');
}

/** The server has this lot already, with something else in it. */
export function isRecordedOtherwise(error: unknown): boolean {
  return ['weighing-already-recorded', 'weighing-conflict'].includes(codeOf(error) ?? '');
}

export function explainWeighingRefusal(error: unknown): string {
  return REFUSALS[codeOf(error) ?? ''] ?? 'Le serveur a refusé. Appelez le responsable si cela continue.';
}

function codeOf(error: unknown): string | undefined {
  return error instanceof HttpErrorResponse ? error.error?.code : undefined;
}
