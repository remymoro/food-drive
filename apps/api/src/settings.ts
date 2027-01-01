export interface Settings {
  databaseUrl: string;
  /** The network address that the API listens on. */
  host: string;
  port: number;
  /** The address of our own pages, exactly as browsers show it. */
  publicOrigin: string;
  /** How many proxies of ours stand between the browsers and the API. */
  trustedProxyHops: number;
}

/** The program must not start. The message names the settings, never their value. */
export class SettingsError extends Error {
  override readonly name = 'SettingsError';
}

const WRONG_DATABASE_URL =
  'DATABASE_URL must look like postgresql://user:password@host:5432/database.';

/** Reads the environment once, at the start. Everything wrong is reported together. */
export function readSettings(environment: Record<string, string | undefined>): Settings {
  const {
    DATABASE_URL = '',
    HOST = '127.0.0.1',
    API_PORT = '3000',
    PUBLIC_ORIGIN = '',
    TRUSTED_PROXY_HOPS = '0',
  } = environment;
  const problems: string[] = [];
  if (!isPostgresAddress(DATABASE_URL)) {
    problems.push(WRONG_DATABASE_URL);
  }
  if (HOST.trim() === '') {
    problems.push('HOST must not be empty.');
  }
  const port = /^\d+$/.test(API_PORT) ? Number(API_PORT) : 0;
  if (port < 1 || port > 65_535) {
    problems.push('API_PORT must be a whole number from 1 to 65535.');
  }
  if (!isPublicOrigin(PUBLIC_ORIGIN)) {
    problems.push('PUBLIC_ORIGIN must look like https://food-drive.example, without a final slash.');
  }
  if (!/^[0-5]$/.test(TRUSTED_PROXY_HOPS)) {
    problems.push('TRUSTED_PROXY_HOPS must be a whole number from 0 to 5.');
  }
  if (problems.length > 0) {
    throw new SettingsError(problems.join('\n'));
  }
  return {
    databaseUrl: DATABASE_URL,
    host: HOST,
    port,
    publicOrigin: PUBLIC_ORIGIN,
    trustedProxyHops: Number(TRUSTED_PROXY_HOPS),
  };
}

/** For a program that only needs the database. */
export function readDatabaseUrl({ DATABASE_URL = '' }: Record<string, string | undefined>): string {
  if (!isPostgresAddress(DATABASE_URL)) {
    throw new SettingsError(WRONG_DATABASE_URL);
  }
  return DATABASE_URL;
}

/** Its shape only. The program then checks that the database really lets it in. */
function isPostgresAddress(value: string): boolean {
  if (value !== value.trim() || !URL.canParse(value)) {
    return false;
  }
  const { protocol, username, hostname, port, pathname } = new URL(value);
  return (
    ['postgresql:', 'postgres:'].includes(protocol) &&
    username !== '' &&
    hostname !== '' &&
    port !== '0' &&
    /^\/[^/]+$/.test(pathname)
  );
}

/** Without encryption, only for this machine: the session cookie needs HTTPS elsewhere. */
function isPublicOrigin(value: string): boolean {
  if (!URL.canParse(value)) {
    return false;
  }
  const { origin, protocol, hostname } = new URL(value);
  const isLocal = protocol === 'http:' && ['localhost', '127.0.0.1'].includes(hostname);
  return origin === value && (protocol === 'https:' || isLocal);
}
