import { describe, expect, it } from 'vitest';
import { FoodDrive } from './index.js';

describe('creating a food drive', () => {
  it('starts in preparation', () => {
    expect(FoodDrive.create({ id: 'drive-2027' }).status).toBe('preparation');
  });
});
