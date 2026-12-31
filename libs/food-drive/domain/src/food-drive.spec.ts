import { describe, expect, it } from 'vitest';
import { FoodDrive } from './index.js';

const valid = { id: 'drive-2027', name: 'Collecte 2027' };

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
});
