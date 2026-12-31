export interface Settings {
  databaseUrl: string;
  /** The network address that the API listens on. */
  host: string;
  port: number;
}

/** The program must not start. The message names the settings, never their value. */
export class SettingsError extends Error {
  override readonly name = 'SettingsError';
}

/** Reads the environment once, at the start. Everything wrong is reported together. */
export function readSettings(environment: Record<string, string | undefined>): Settings {
  const { DATABASE_URL = '', HOST = '127.0.0.1', PORT = '3000' } = environment;
  const problems: string[] = [];
  if (!isPostgresAddress(DATABASE_URL)) {
    problems.push('DATABASE_URL must be the address of a PostgreSQL database.');
  }
  if (HOST.trim() === '') {
    problems.push('HOST must not be empty.');
  }
  const port = /^\d+$/.test(PORT) ? Number(PORT) : 0;
  if (port < 1 || port > 65_535) {
    problems.push('PORT must be a whole number from 1 to 65535.');
  }
  if (problems.length > 0) {
    throw new SettingsError(problems.join('\n'));
  }
  return { databaseUrl: DATABASE_URL, host: HOST, port };
}

function isPostgresAddress(value: string): boolean {
  if (!URL.canParse(value)) {
    return false;
  }
  const { protocol, hostname } = new URL(value);
  return ['postgresql:', 'postgres:'].includes(protocol) && hostname !== '';
}
