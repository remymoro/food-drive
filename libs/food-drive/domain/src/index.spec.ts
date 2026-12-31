import { describe, expect, it } from 'vitest';
import { CONTEXT_NAME } from './index.js';

describe('food-drive domain library', () => {
  it('can be imported and tested', () => {
    expect(CONTEXT_NAME).toBe('broken on purpose');
  });
});
