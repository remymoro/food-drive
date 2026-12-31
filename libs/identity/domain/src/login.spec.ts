import { describe, expect, it } from 'vitest';
import { Login } from './index.js';

describe('Login', () => {
  it.each([
    ['agen', 'agen'],
    ['  Agen ', 'agen'],
    ['Admin@Example.org', 'admin@example.org'],
    // The same letters, typed in one or two characters.
    ['e\u0301te', '\u00e9te'],
  ])('is the same however it is typed: %j', (typed, value) => {
    expect(Login.create(typed).value).toBe(value);
  });

  it.each(['', '  ', 'ab', 'x'.repeat(101), 'two words', 'tab\there'])('refuses %j', (typed) => {
    expect(() => Login.create(typed)).toThrow(expect.objectContaining({ code: 'login-invalid' }));
  });

  it('accepts from 3 to 100 characters', () => {
    expect(Login.create('abc').value).toBe('abc');
    expect(Login.create('x'.repeat(100)).value).toHaveLength(100);
  });
});
