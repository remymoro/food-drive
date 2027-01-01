/** Who asks. It comes from the session: a center never chooses what it may see. */
export type Viewer = { role: 'administrator' } | { role: 'center'; centerId: string };
