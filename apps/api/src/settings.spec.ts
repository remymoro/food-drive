import { describe, expect, it } from 'vitest';
import { readSettings } from './settings.js';

const DATABASE_URL = 'postgresql://someone:s3cret@database:5432/food_drive';

describe('the settings', () => {
  it('come from the environment', () => {
    expect(readSettings({ DATABASE_URL, HOST: '0.0.0.0', PORT: '8080' })).toEqual({
      databaseUrl: DATABASE_URL,
      host: '0.0.0.0',
      port: 8080,
    });
  });

  it('only let this machine in, unless told otherwise', () => {
    expect(readSettings({ DATABASE_URL })).toEqual({
      databaseUrl: DATABASE_URL,
      host: '127.0.0.1',
      port: 3000,
    });
  });

  it.each([
    undefined,
    '',
    ' ',
    'database',
    'mysql://someone@database/food_drive',
    'postgresql://',
    'postgresql://database/food_drive',
    'postgresql://someone@database',
    'postgresql://someone@database/',
    'postgresql://someone@database/food_drive/other',
    'postgresql://someone@database:0/food_drive',
    ` ${DATABASE_URL}`,
  ])(
    'need the address of a PostgreSQL database, not %j',
    (value) => {
      expect(() => readSettings({ DATABASE_URL: value })).toThrow(/DATABASE_URL/);
    },
  );

  it.each(['0', '65536', '80.5', '-1', 'http', ' ', '1e3'])('need a real port, not %j', (PORT) => {
    expect(() => readSettings({ DATABASE_URL, PORT })).toThrow(/PORT/);
  });

  it('say everything that is wrong at once, and never show a value', () => {
    const read = () =>
      readSettings({ DATABASE_URL: 'mysql://someone:s3cret@database/x', PORT: 'http', HOST: ' ' });

    expect(read).toThrow(/DATABASE_URL.*\n.*HOST.*\n.*PORT/);
    expect(read).not.toThrow(/s3cret/);
  });
});
