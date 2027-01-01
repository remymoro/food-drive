import type { Provider } from '@nestjs/common';
import { Identify, OpenSession, SignIn, SignOut } from '@food-drive/identity-application';
import {
  Argon2PasswordHasher,
  PrismaAccountRepository,
  PrismaSessionRepository,
  PrismaSignInAttemptRepository,
  RandomTokens,
} from '@food-drive/identity-infrastructure';
import { type Database, RandomIds, SystemClock } from '@food-drive/shared-infrastructure';
import { DATABASE } from '../database.js';

const clock = new SystemClock();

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
];
