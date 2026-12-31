import { describe, expect, it } from 'vitest';
import { Login, Password } from './index.js';

const login = Login.create('agen');
const choose = (typed: string) => Password.choose(typed, login);

describe('Password', () => {
  it('has 12 to 128 characters', () => {
    expect(choose('x'.repeat(12)).reveal()).toBe('x'.repeat(12));
    expect(choose('x'.repeat(128)).reveal()).toBe('x'.repeat(128));
    expect(() => choose('x'.repeat(11))).toThrow(
      expect.objectContaining({ code: 'password-too-short' }),
    );
    expect(() => choose('x'.repeat(129))).toThrow(
      expect.objectContaining({ code: 'password-too-long' }),
    );
  });

  it('counts what a person sees: an emoji is one character', () => {
    expect(() => choose('\u{1F34E}'.repeat(11))).toThrow(
      expect.objectContaining({ code: 'password-too-short' }),
    );
  });

  it('keeps its spaces and capitals', () => {
    expect(choose(' Correct Horse ').reveal()).toBe(' Correct Horse ');
  });

  it.each(['agen-collecte', 'La Collecte AGEN'])('does not contain the login: %s', (typed) => {
    expect(() => choose(typed)).toThrow(
      expect.objectContaining({ code: 'password-contains-login' }),
    );
  });

  it('is the same on every keyboard', () => {
    // The same accent, typed in one or two characters.
    expect(choose('e\u0301te en Gascogne').reveal()).toBe(
      Password.typed('\u00e9te en Gascogne').reveal(),
    );
  });

  it('never shows itself by accident', () => {
    const password = choose('correct horse');

    expect(String(password)).toBe('[password]');
    expect(`${password}`).not.toContain('horse');
    expect(JSON.stringify({ password })).toBe('{"password":"[password]"}');
    expect(Object.values(password)).toEqual([]);
  });
});
