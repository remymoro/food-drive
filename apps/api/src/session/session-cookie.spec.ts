import { describe, expect, it } from 'vitest';
import { readSessionToken } from './session-cookie.js';

describe('the token in the cookies of a request', () => {
  it.each([
    ['__Host-session=abc', 'abc'],
    ['theme=dark; __Host-session=abc; lang=fr', 'abc'],
    ['session=abc', undefined],
    ['x__Host-session=abc', undefined],
    ['__Host-session=', undefined],
    ['', undefined],
    [undefined, undefined],
    // Two different ones: impossible to know which is ours.
    ['__Host-session=abc; __Host-session=def', undefined],
  ])('%j gives %j', (header, token) => {
    expect(readSessionToken(header)).toBe(token);
  });
});
