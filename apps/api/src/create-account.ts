import { CreateAccount } from '@food-drive/identity-application';
import { Argon2PasswordHasher, PrismaAccountRepository } from '@food-drive/identity-infrastructure';
import { DomainError } from '@food-drive/shared-domain';
import { openDatabase, RandomIds } from '@food-drive/shared-infrastructure';
import { describeCrash } from './errors/describe-crash.js';
import { readPassword } from './read-password.js';
import { readDatabaseUrl, SettingsError } from './settings.js';

const USAGE = 'Usage: npm run account -- administrator LOGIN';

/**
 * Somebody must create the first account before anybody can sign in: it is done on the
 * server itself, and no route of the API leads here.
 */
async function createAccount([kind, login, ...others]: string[]): Promise<void> {
  if (kind !== 'administrator' || login === undefined || others.length > 0) {
    throw new SettingsError(USAGE);
  }
  const database = openDatabase(readDatabaseUrl(process.env));
  try {
    const password = await readPassword(process.stdin, process.stdout);
    const accounts = new PrismaAccountRepository(database);
    const create = new CreateAccount(accounts, new Argon2PasswordHasher(), new RandomIds());
    await create.execute({ login, password, role: { kind: 'administrator' } });
    console.log(`The administrator "${login}" can sign in.`);
  } finally {
    await database.$disconnect();
  }
}

try {
  await createAccount(process.argv.slice(2));
} catch (error) {
  const isExpected = error instanceof SettingsError || error instanceof DomainError;
  console.error(isExpected ? error.message : describeCrash(error));
  process.exitCode = 1;
}
