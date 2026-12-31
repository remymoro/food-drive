import { DomainError } from '@food-drive/shared-domain';
import type { Directory } from './directory.js';

export async function assertActiveCenter(directory: Directory, centerId: string): Promise<void> {
  if (!(await directory.centerIds()).includes(centerId)) {
    throw new DomainError('center-not-found', `There is no active center "${centerId}".`);
  }
}
