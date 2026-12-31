import { describe, expect, it } from 'vitest';
import { FoodDrive } from './index.js';

const valid = {
  id: 'drive-2027',
  name: 'Collecte 2027',
  startDay: '2027-02-05',
  endDay: '2027-03-15',
};

describe('creating a food drive', () => {
  it('starts in preparation', () => {
    expect(FoodDrive.create(valid).status).toBe('preparation');
  });

  it('keeps its name', () => {
    expect(FoodDrive.create(valid).name.value).toBe('Collecte 2027');
  });

  it('is refused without a name', () => {
    expect(() => FoodDrive.create({ ...valid, name: '' })).toThrow(
      expect.objectContaining({ code: 'food-drive-name-required' }),
    );
  });

  it('is refused when it ends before it starts', () => {
    expect(() => FoodDrive.create({ ...valid, endDay: '2027-02-04' })).toThrow(
      expect.objectContaining({ code: 'period-end-not-after-start' }),
    );
  });
});
