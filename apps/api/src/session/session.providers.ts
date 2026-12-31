import type { Provider } from '@nestjs/common';
import { SignIn } from '@food-drive/identity-application';
import {
  Argon2PasswordHasher,
  PrismaAccountRepository,
  PrismaSignInAttemptRepository,
} from '@food-drive/identity-infrastructure';
import { type Database, RandomIds, SystemClock } from '@food-drive/shared-infrastructure';
import { DATABASE } from '../database.js';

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
        new SystemClock(),
      ),
  },
];
