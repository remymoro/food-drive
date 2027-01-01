import { z } from 'zod';

/**
 * What GET /api/session answers, for the API that writes it and the website that reads it.
 * It only opens the right space: the API checks the rights again on every request.
 */
export const sessionSchema = z.discriminatedUnion('role', [
  z.object({ login: z.string().min(1), role: z.literal('administrator') }),
  z.object({ login: z.string().min(1), role: z.literal('center'), centerId: z.string().min(1) }),
]);

export type SessionBody = z.infer<typeof sessionSchema>;
