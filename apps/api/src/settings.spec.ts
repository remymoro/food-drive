import { describe, expect, it } from 'vitest';
import { readDatabaseUrl, readSettings } from './settings.js';

const DATABASE_URL = 'postgresql://someone:s3cret@database:5432/food_drive';
const PUBLIC_ORIGIN = 'https://food-drive.example';
const RIGHT = { DATABASE_URL, PUBLIC_ORIGIN };

describe('the settings', () => {
  it('come from the environment', () => {
    expect(
      readSettings({ ...RIGHT, HOST: '0.0.0.0', API_PORT: '8080', TRUSTED_PROXY_HOPS: '2' }),
    ).toEqual({
      databaseUrl: DATABASE_URL,
      host: '0.0.0.0',
      port: 8080,
      publicOrigin: PUBLIC_ORIGIN,
      trustedProxyHops: 2,
    });
  });

  it('only let this machine in, unless told otherwise', () => {
    expect(readSettings(RIGHT)).toEqual({
      databaseUrl: DATABASE_URL,
      host: '127.0.0.1',
      port: 3000,
      publicOrigin: PUBLIC_ORIGIN,
      trustedProxyHops: 0,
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
      expect(() => readSettings({ ...RIGHT, DATABASE_URL: value })).toThrow(/DATABASE_URL/);
    },
  );

  it.each(['0', '65536', '80.5', '-1', 'http', ' ', '1e3'])('need a real port, not %j', (API_PORT) => {
    expect(() => readSettings({ ...RIGHT, API_PORT })).toThrow(/API_PORT/);
  });

  it.each(['-1', '6', 'all', '', '1.5'])(
    'only trust a known number of proxies, not %j',
    (TRUSTED_PROXY_HOPS) => {
      expect(() => readSettings({ ...RIGHT, TRUSTED_PROXY_HOPS })).toThrow(
        /TRUSTED_PROXY_HOPS/,
      );
    },
  );

  it.each([
    undefined,
    '',
    'food-drive.example',
    'https://food-drive.example/',
    'https://food-drive.example/app',
    'https://FOOD-DRIVE.example',
    'https://food-drive.example:443',
    'https://someone@food-drive.example',
    'http://food-drive.example',
    'ftp://food-drive.example',
    'null',
  ])('need the exact address that browsers show, not %j', (value) => {
    expect(() => readSettings({ ...RIGHT, PUBLIC_ORIGIN: value })).toThrow(/PUBLIC_ORIGIN/);
  });

  it.each(['https://food-drive.example:8443', 'http://localhost:4200', 'http://127.0.0.1:3000'])(
    'accept %s: only this machine does without encryption',
    (value) => {
      const { publicOrigin } = readSettings({ ...RIGHT, PUBLIC_ORIGIN: value });
      expect(publicOrigin).toBe(value);
    },
  );

  it('say everything that is wrong at once, and never show a value', () => {
    const read = () =>
      readSettings({ DATABASE_URL: 'mysql://someone:s3cret@database/x', API_PORT: 'http', HOST: ' ' });

    expect(read).toThrow(/DATABASE_URL.*\n.*HOST.*\n.*API_PORT.*\n.*PUBLIC_ORIGIN/);
    expect(read).not.toThrow(/s3cret/);
  });
});

it('a program that only needs the database asks for nothing else', () => {
  expect(readDatabaseUrl({ DATABASE_URL })).toBe(DATABASE_URL);
  expect(() => readDatabaseUrl({})).toThrow(/^DATABASE_URL/);
});
