import { describe, expect, it } from 'vitest';
import { FoodDriveName } from './food-drive-name.js';

describe('the name of a food drive', () => {
  it.each(['', '   '])('is required: « %s » is refused', (input) => {
    expect(() => FoodDriveName.create(input)).toThrow(
      expect.objectContaining({ code: 'food-drive-name-required' }),
    );
  });

  it('has at most 100 characters', () => {
    expect(FoodDriveName.create('a'.repeat(100)).value).toHaveLength(100);
    expect(() => FoodDriveName.create('a'.repeat(101))).toThrow(
      expect.objectContaining({ code: 'food-drive-name-too-long' }),
    );
  });

  it('ignores the spaces around it', () => {
    expect(FoodDriveName.create('  Collecte 2027 ').value).toBe('Collecte 2027');
  });
});
