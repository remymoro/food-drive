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

  it.each([TypeError, ReferenceError, RangeError, SyntaxError])(
    'never repeats the message, even of a %o',
    (Mistake) => {
      const text = describeCrash(new Mistake('"someone@example.org" is not a valid phone number'));

      expect(text).toMatch(new RegExp(`^${Mistake.name}\\n {4}at .*describe-crash\\.spec\\.ts`));
      expect(text).not.toMatch(/someone|phone/);
    },
  );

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
