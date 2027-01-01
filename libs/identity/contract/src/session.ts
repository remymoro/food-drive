import { z } from 'zod';

const account = { accountId: z.string().min(1), login: z.string().min(1) };

/**
 * What GET /api/session answers, for the API that writes it and the website that reads it.
 * It only opens the right space: the API checks the rights again on every request.
 */
export const sessionSchema = z.discriminatedUnion('role', [
  z.object({ ...account, role: z.literal('administrator') }),
  z.object({ ...account, role: z.literal('center'), centerId: z.string().min(1) }),
]);

export type SessionBody = z.infer<typeof sessionSchema>;

/**
 * The account on the screen, in every private request of the website. All the tabs of a browser
 * share one cookie: a late tab could otherwise show one account and act for another.
 * It proves nothing, and opens nothing: the cookie does.
 */
export const ACCOUNT_HEADER = 'x-account-id';
