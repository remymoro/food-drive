import { describe, expect, it } from 'vitest';
import { CalendarDay } from './calendar-day.js';

describe('a calendar day', () => {
  it.each(['2027-02-05', '2028-02-29'])('accepts %s', (input) => {
    expect(CalendarDay.parse(input).value).toBe(input);
  });

  it.each(['', '05/02/2027', '2027-2-5', '2027-02-30', '2027-02-29', '2027-13-01', '2027-02-05T10:00'])(
    'refuses « %s »',
    (input) => {
      expect(() => CalendarDay.parse(input)).toThrow(
        expect.objectContaining({ code: 'calendar-day-invalid' }),
      );
    },
  );

  it('knows which day comes after the other', () => {
    const january = CalendarDay.parse('2027-01-31');
    const february = CalendarDay.parse('2027-02-01');

    expect(february.isAfter(january)).toBe(true);
    expect(january.isAfter(february)).toBe(false);
    expect(january.isAfter(january)).toBe(false);
  });

  it.each([
    ['in winter, one hour ahead of UTC', '2027-02-04T22:59:59Z', '2027-02-04'],
    ['in winter, one hour ahead of UTC', '2027-02-04T23:00:00Z', '2027-02-05'],
    ['in summer, two hours ahead of UTC', '2027-07-04T21:59:59Z', '2027-07-04'],
    ['in summer, two hours ahead of UTC', '2027-07-04T22:00:00Z', '2027-07-05'],
  ])('changes at midnight in Paris: %s, %s is %s', (_, instant, day) => {
    expect(CalendarDay.inParis(new Date(instant)).value).toBe(day);
  });
});
