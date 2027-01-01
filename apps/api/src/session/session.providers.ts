import type { Provider } from '@nestjs/common';
import {
  Identify,
  OpenSession,
  RecordSecurityEvent,
  SignIn,
  SignOut,
} from '@food-drive/identity-application';
import {
  Argon2PasswordHasher,
  PrismaAccountRepository,
  PrismaSecurityLog,
  PrismaSessionRepository,
  PrismaSignInAttemptRepository,
  PrismaTransaction,
  RandomTokens,
} from '@food-drive/identity-infrastructure';
import { type Database, RandomIds, SystemClock } from '@food-drive/shared-infrastructure';
import { DATABASE } from '../database.js';

const clock = new SystemClock();

const recorderOn = (database: Database) =>
  new RecordSecurityEvent(new PrismaSecurityLog(database), clock);

/** The use cases know nothing about NestJS: they are put together here. */
export const sessionProviders: Provider[] = [
  {
    provide: SignIn,
    inject: [DATABASE],
    useFactory: (database: Database) =>
      new SignIn(
        new PrismaAccountRepository(database),
        new Argon2PasswordHasher(),
        new PrismaSignInAttemptRepository(database),
        new RandomIds(),
        clock,
        new OpenSession(new PrismaSessionRepository(database), new RandomTokens(), clock),
        recorderOn(database),
        new PrismaTransaction(database),
      ),
  },
  {
    provide: Identify,
    inject: [DATABASE],
    useFactory: (database: Database) =>
      new Identify(
        new PrismaSessionRepository(database),
        new PrismaAccountRepository(database),
        clock,
      ),
  },
  {
    provide: SignOut,
    inject: [DATABASE],
    useFactory: (database: Database) => new SignOut(new PrismaSessionRepository(database)),
  },
  {
    provide: RecordSecurityEvent,
    inject: [DATABASE],
    useFactory: recorderOn,
  },
];
