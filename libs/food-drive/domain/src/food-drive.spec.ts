import { describe, expect, it } from 'vitest';
import { FoodDrive, type FoodDriveSnapshot } from './index.js';

const valid = {
  id: 'drive-2027',
  name: 'Collecte 2027',
  startDay: '2027-02-05',
  endDay: '2027-03-15',
};

const now = new Date('2027-01-10T09:00:00Z');

describe('creating a food drive', () => {
  it('starts in preparation', () => {
    expect(FoodDrive.create(valid, now).status).toBe('preparation');
  });

  it('keeps its name', () => {
    expect(FoodDrive.create(valid, now).name.value).toBe('Collecte 2027');
  });

  it('belongs to the year of its first day', () => {
    const overNewYear = { ...valid, startDay: '2027-12-20', endDay: '2028-01-10' };

    expect(FoodDrive.create(overNewYear, now).year).toBe(2027);
  });

  it('is refused without a name', () => {
    expect(() => FoodDrive.create({ ...valid, name: '' }, now)).toThrow(
      expect.objectContaining({ code: 'food-drive-name-required' }),
    );
  });

  it('is refused when it ends before it starts', () => {
    expect(() => FoodDrive.create({ ...valid, endDay: '2027-02-04' }, now)).toThrow(
      expect.objectContaining({ code: 'period-end-not-after-start' }),
    );
  });

  describe('at 00:30 in Paris on 5 February, still 4 February in UTC', () => {
    const justAfterMidnight = new Date('2027-02-04T23:30:00Z');

    it('can start today', () => {
      const today = { ...valid, startDay: '2027-02-05' };

      expect(FoodDrive.create(today, justAfterMidnight).period.start.value).toBe('2027-02-05');
    });

    it('cannot start yesterday', () => {
      const yesterday = { ...valid, startDay: '2027-02-04' };

      expect(() => FoodDrive.create(yesterday, justAfterMidnight)).toThrow(
        expect.objectContaining({ code: 'food-drive-start-in-past' }),
      );
    });
  });
});

describe('reloading a food drive', () => {
  it('gives back exactly what was stored', () => {
    const snapshot = FoodDrive.create(valid, now).toSnapshot();

    expect(snapshot).toEqual({ ...valid, status: 'preparation' });
    expect(FoodDrive.restore(snapshot).toSnapshot()).toEqual(snapshot);
  });

  it('does not replay the rules of its creation', () => {
    // Today, creation would refuse this name and this one-day period.
    const old: FoodDriveSnapshot = {
      id: 'drive-1998',
      name: 'a'.repeat(101),
      startDay: '1998-02-05',
      endDay: '1998-02-05',
      status: 'preparation',
    };

    expect(FoodDrive.restore(old).toSnapshot()).toEqual(old);
  });
});
