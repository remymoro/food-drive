import { describe, expect, it } from 'vitest';
import { describeCrash } from './describe-crash.js';

describe('what the log says about a crash', () => {
  it('is its type, its code and where it comes from, without its message', () => {
    const error = Object.assign(new Error('Key (email)=(someone@example.org) already exists'), {
      code: 'P2002',
    });

    const text = describeCrash(error);

    expect(text).toMatch(/^Error P2002\n {4}at .*describe-crash\.spec\.ts/);
    expect(text).not.toContain('someone');
  });

  it('keeps the message of a mistake in the code: it only names variables', () => {
    const text = describeCrash(new TypeError("Cannot read properties of undefined (reading 'x')"));

    expect(text).toMatch(/^TypeError: Cannot read properties of undefined \(reading 'x'\)\n {4}at /);
  });

  it('follows the causes, up to three', () => {
    const wrap = (cause: unknown, code: string) =>
      Object.assign(new Error('postgresql://someone:s3cret@database', { cause }), { code });
    const text = describeCrash(wrap(wrap(wrap(wrap(null, 'D'), 'C'), 'B'), 'A'));

    expect(text.match(/Error [A-D]/g)).toEqual(['Error A', 'Error B', 'Error C']);
    expect(text).not.toContain('s3cret');
  });

  it('never shows data hidden in a code, a message of several lines or a strange error', () => {
    const several = new Error('Invalid value:\n    at someone@example.org:1:2\n  phone: 0600000000');
    expect(describeCrash(several)).not.toMatch(/someone|0600000000/);
    expect(describeCrash(Object.assign(new Error(), { code: 'someone@example.org' }))).toMatch(
      /^Error\n/,
    );
    expect(describeCrash('someone@example.org')).toBe('string');
    expect(describeCrash(undefined)).toBe('undefined');
  });
});
