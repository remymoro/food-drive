import { describe, expect, it } from 'vitest';
import { RecordSecurityEvent } from './index.js';
import { InMemorySecurityLog } from './testing/index.js';

describe('RecordSecurityEvent', () => {
  it('dates the event, and forgets those of more than 183 days', async () => {
    const log = new InMemorySecurityLog();
    let now = new Date('2027-02-01T10:00:00Z');
    const record = new RecordSecurityEvent(log, { now: () => now });
    const event = { type: 'sign-in-refused', address: '192.0.2.1' } as const;
    await record.execute(event);

    now = new Date('2027-08-03T10:00:00Z');
    await record.execute(event);
    expect(log.all()).toHaveLength(2);

    now = new Date('2027-08-03T10:00:01Z');
    await record.execute(event);
    expect(log.all().map(({ at }) => at.toISOString())).toEqual([
      '2027-08-03T10:00:00.000Z',
      '2027-08-03T10:00:01.000Z',
    ]);
  });
});
