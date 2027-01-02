import { describe, expect, it } from 'vitest';
import { emailFrom, phoneFrom } from './contact.js';

describe('a phone number', () => {
  it.each(['01 23 45 67 89', '+33 1.23.45.67.89', '(01) 23-45-67'])('accepts %s', (phone) => {
    expect(phoneFrom(` ${phone} `)).toBe(phone);
  });

  it.each(['12345', '1234567890123456', 'ask the office', '01 23 45 67 89 ext 2', '1+234567'])(
    'refuses %s',
    (phone) => {
      expect(() => phoneFrom(phone)).toThrow(expect.objectContaining({ code: 'phone-invalid' }));
    },
  );
});

describe('an e-mail address', () => {
  it('keeps what was typed', () => {
    expect(emailFrom(' north@example.org ')).toBe('north@example.org');
  });

  it.each(['north', 'north@example', 'north@@example.org', 'two words@example.org'])(
    'refuses %s',
    (email) => {
      expect(() => emailFrom(email)).toThrow(expect.objectContaining({ code: 'email-invalid' }));
    },
  );
});

it('has nothing to keep when nothing was typed', () => {
  expect([phoneFrom('  '), emailFrom('')]).toEqual([undefined, undefined]);
});
