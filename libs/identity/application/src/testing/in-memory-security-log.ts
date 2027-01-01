import type { SecurityEvent, SecurityLog } from '../security-log.js';

export class InMemorySecurityLog implements SecurityLog {
  #events: SecurityEvent[] = [];

  async add(event: SecurityEvent): Promise<void> {
    this.#events.push(event);
  }

  async removeBefore(instant: Date): Promise<void> {
    this.#events = this.#events.filter(({ at }) => at >= instant);
  }

  /** For assertions only: what was saved. */
  all(): SecurityEvent[] {
    return this.#events;
  }
}
