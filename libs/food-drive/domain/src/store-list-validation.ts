import type { Signature } from './signature.js';

/** A center says, once per food drive, that its list of stores is ready. */
export interface StoreListValidation {
  readonly foodDriveId: string;
  readonly centerId: string;
  readonly signature: Signature;
}
