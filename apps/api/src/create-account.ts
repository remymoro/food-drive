import { CreateAccount } from '@food-drive/identity-application';
import {
  Argon2PasswordHasher,
  PrismaAccountRepository,
  PrismaCenters,
} from '@food-drive/identity-infrastructure';
import type { Role } from '@food-drive/identity-domain';
import { DomainError } from '@food-drive/shared-domain';
import { type Database, openDatabase, RandomIds } from '@food-drive/shared-infrastructure';
import { describeCrash } from './errors/describe-crash.js';
import { readPassword } from './read-password.js';
import { readDatabaseUrl, SettingsError } from './settings.js';

const USAGE = `Usage:
  npm run account -- administrator LOGIN
  npm run account -- center LOGIN CENTER-ID`;

interface Order {
  login: string;
  role: Role;
}

function readOrder([kind, login, ...others]: string[]): Order {
  const [centerId] = others;
  if (kind === 'administrator' && login !== undefined && others.length === 0) {
    return { login, role: { kind } };
  }
  if (kind === 'center' && login !== undefined && centerId !== undefined && others.length === 1) {
    return { login, role: { kind, centerId } };
  }
  throw new SettingsError(USAGE);
}

/**
 * Somebody must create the first accounts before anybody can sign in: it is done on the
 * server itself, and no route of the API leads here.
 */
async function createAccount({ login, role }: Order, database: Database): Promise<void> {
  const password = await readPassword(process.stdin, process.stdout);
  const create = new CreateAccount(
    new PrismaAccountRepository(database),
    new Argon2PasswordHasher(),
    new RandomIds(),
    new PrismaCenters(database),
  );
  await create.execute({ login, password, role });
  console.log(`The account "${login}" can sign in.`);
}

try {
  const order = readOrder(process.argv.slice(2));
  const database = openDatabase(readDatabaseUrl(process.env));
  try {
    await createAccount(order, database);
  } finally {
    await database.$disconnect();
  }
} catch (error) {
  const isExpected = error instanceof SettingsError || error instanceof DomainError;
  console.error(isExpected ? error.message : describeCrash(error));
  process.exitCode = 1;
}
