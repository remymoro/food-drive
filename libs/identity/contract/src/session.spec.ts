import { describe, expect, it } from 'vitest';
import { sessionSchema } from './session.js';

const ADMINISTRATOR = { login: 'office', role: 'administrator' };
const CENTER = { login: 'agen', role: 'center', centerId: 'center-1' };

describe('what the API says of a session', () => {
  it.each([ADMINISTRATOR, CENTER])('can be %j', (session) => {
    expect(sessionSchema.parse(session)).toEqual(session);
  });

  it.each([
    ['a center without its id', { login: 'agen', role: 'center' }],
    ['an empty id', { ...CENTER, centerId: '' }],
    ['an unknown role', { login: 'agen', role: 'volunteer' }],
    ['no login', { role: 'administrator' }],
    ['the page of a proxy', '<html></html>'],
    ['nothing', undefined],
  ])('cannot be %s', (_, answer) => {
    expect(sessionSchema.safeParse(answer).success).toBe(false);
  });

  it('may say more one day: an open page ignores what it does not know', () => {
    expect(sessionSchema.parse({ ...CENTER, centerName: 'Agen' })).toEqual(CENTER);
  });
});
