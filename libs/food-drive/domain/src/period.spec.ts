import { describe, expect, it } from 'vitest';
import { CalendarDay } from './calendar-day.js';
import { Period } from './period.js';

const period = (start: string, end: string) =>
  Period.create(CalendarDay.parse(start), CalendarDay.parse(end));

describe('the period of a food drive', () => {
  it('ends after it starts', () => {
    expect(period('2027-02-05', '2027-02-06')).toMatchObject({
      start: { value: '2027-02-05' },
      end: { value: '2027-02-06' },
    });
  });

  it.each([
    ['the day before', '2027-02-04'],
    ['the same day', '2027-02-05'],
  ])('refuses to end %s', (_, end) => {
    expect(() => period('2027-02-05', end)).toThrow(
      expect.objectContaining({ code: 'period-end-not-after-start' }),
    );
  });
});
