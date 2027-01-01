import { HttpErrorResponse } from '@angular/common/http';

const MESSAGES: Record<string, string> = {
  'sign-in-refused':
    'L’identifiant ou le mot de passe n’est pas le bon. Vérifiez les majuscules, puis recommencez.',
  'too-many-attempts': 'Il y a eu trop d’essais. Attendez 15 minutes, puis recommencez.',
};
const UNREACHABLE =
  'Le serveur ne répond pas. Vérifiez la connexion à Internet, puis recommencez.';
const UNEXPECTED =
  'La connexion n’a pas marché. Recommencez. Si cela continue, prévenez l’administrateur.';

/** The password was right, but nobody is signed in just after. */
export const NOT_KEPT =
  'Ce navigateur n’a pas gardé votre connexion. Autorisez les cookies pour ce site, puis recommencez.';

/** What to tell somebody who could not sign in. Never what the server says of itself. */
export function explainRefusal(error: unknown): string {
  if (!(error instanceof HttpErrorResponse)) {
    return UNEXPECTED;
  }
  const isUnreachable = error.status === 0 || error.status >= 500;
  return MESSAGES[String(error.error?.code)] ?? (isUnreachable ? UNREACHABLE : UNEXPECTED);
}
