export interface Settings {
  databaseUrl: string;
  /** The network address that the API listens on. */
  host: string;
  port: number;
  /** How many proxies of ours stand between the browsers and the API. */
  trustedProxyHops: number;
}

/** The program must not start. The message names the settings, never their value. */
export class SettingsError extends Error {
  override readonly name = 'SettingsError';
}

/** Reads the environment once, at the start. Everything wrong is reported together. */
export function readSettings(environment: Record<string, string | undefined>): Settings {
  const {
    DATABASE_URL = '',
    HOST = '127.0.0.1',
    PORT = '3000',
    TRUSTED_PROXY_HOPS = '0',
  } = environment;
  const problems: string[] = [];
  if (!isPostgresAddress(DATABASE_URL)) {
    problems.push('DATABASE_URL must look like postgresql://user:password@host:5432/database.');
  }
  if (HOST.trim() === '') {
    problems.push('HOST must not be empty.');
  }
  const port = /^\d+$/.test(PORT) ? Number(PORT) : 0;
  if (port < 1 || port > 65_535) {
    problems.push('PORT must be a whole number from 1 to 65535.');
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
    trustedProxyHops: Number(TRUSTED_PROXY_HOPS),
  };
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
