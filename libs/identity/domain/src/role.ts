/**
 * What an account is for. Only an administrator has an account in person: a center shares
 * one, and its volunteers have none.
 */
export type Role = { kind: 'administrator' } | { kind: 'center'; centerId: string };
