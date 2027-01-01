import type { Clock } from '@food-drive/shared-application';
import type { SecurityEvent, SecurityLog } from './security-log.js';

/**
 * Six months: long enough to understand a problem after the food drive. Told on the page
 * /donnees-conservees.
 */
const KEPT_DAYS = 183;

/** Each new event removes the ones that are too old. */
export class RecordSecurityEvent {
  constructor(
    private readonly log: SecurityLog,
    private readonly clock: Clock,
  ) {}

  async execute(event: Omit<SecurityEvent, 'at'>): Promise<void> {
    const at = this.clock.now();
    await this.log.removeBefore(new Date(at.getTime() - KEPT_DAYS * 86_400_000));
    await this.log.add({ ...event, at });
  }
}
