import { describe, expect, it } from 'vitest';
import { sessionSchema } from './session.js';

const ADMINISTRATOR = { accountId: 'account-2', login: 'office', role: 'administrator' };
const CENTER = { accountId: 'account-1', login: 'agen', role: 'center', centerId: 'center-1' };

describe('what the API says of a session', () => {
  it.each([ADMINISTRATOR, CENTER])('can be %j', (session) => {
    expect(sessionSchema.parse(session)).toEqual(session);
  });

  it.each([
    ['a center without its id', { accountId: 'account-1', login: 'agen', role: 'center' }],
    ['an empty id', { ...CENTER, centerId: '' }],
    ['an unknown role', { accountId: 'account-1', login: 'agen', role: 'volunteer' }],
    ['no login', { accountId: 'account-2', role: 'administrator' }],
    ['no account id', { login: 'office', role: 'administrator' }],
    ['the page of a proxy', '<html></html>'],
    ['nothing', undefined],
  ])('cannot be %s', (_, answer) => {
    expect(sessionSchema.safeParse(answer).success).toBe(false);
  });

  it('may say more one day: an open page ignores what it does not know', () => {
    expect(sessionSchema.parse({ ...CENTER, centerName: 'Agen' })).toEqual(CENTER);
  });
});
