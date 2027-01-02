const NOT_ALLOWED = [
  'store-managed-by-another-center',
  'store-not-in-center',
  'weighing-of-another-center',
];

/** The HTTP status of a business rule that said no. The screens rely on the code. */
export function statusOfRefusal(code: string): number {
  if (code === 'food-drive-busy' || code === 'directory-busy') {
    return 503;
  }
  if (code === 'sign-in-refused') {
    return 401;
  }
  if (code === 'too-many-attempts') {
    return 429;
  }
  if (NOT_ALLOWED.includes(code)) {
    return 403;
  }
  // The request is well formed: a rule refuses it.
  return code.endsWith('-not-found') ? 404 : 422;
}
