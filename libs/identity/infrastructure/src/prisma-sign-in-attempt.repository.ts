import { createHash } from 'node:crypto';
import type { SignInAttempt, SignInAttemptRepository } from '@food-drive/identity-application';
import { assertFewEnough, fewEnough } from '@food-drive/identity-domain';
import { connectionOf, type Database, inTransaction } from '@food-drive/shared-infrastructure';

export class PrismaSignInAttemptRepository implements SignInAttemptRepository {
  constructor(private readonly database: Database) {}

  async reserve({ id, login, address, at }: SignInAttempt, since: Date): Promise<void> {
    const loginHash = hashOf(login);
    const recent = await inTransaction(this.database, async () => {
      const connection = connectionOf(this.database);
      // A short, database-wide reservation lock for this table alone. It conflicts with
      // itself and with writes, even from a second API server. No password hashing here.
      await connection.$executeRaw`LOCK TABLE identity.sign_in_attempt IN SHARE ROW EXCLUSIVE MODE`;
      const attempts = connection.signInAttempt;
      await attempts.deleteMany({ where: { at: { lt: since } } });

      const counts = {
        sameLoginAndAddress: (await attempts.count({ where: { loginHash, address } })) + 1,
        sameAddress: (await attempts.count({ where: { address } })) + 1,
        sameLogin: (await attempts.count({ where: { loginHash } })) + 1,
      };
      if (fewEnough(counts)) {
        await attempts.create({ data: { id, loginHash, address, at } });
      }
      return counts;
    });
    // The cleanup is committed even if the limits refuse this attempt.
    assertFewEnough(recent);
  }

  async markFailed(id: string): Promise<void> {
    await connectionOf(this.database).signInAttempt.updateMany({
      where: { id },
      data: { failed: true },
    });
  }

  async clearAfterSuccess({ id, login, address }: SignInAttempt): Promise<void> {
    await connectionOf(this.database).signInAttempt.deleteMany({
      where: { OR: [{ id }, { loginHash: hashOf(login), address, failed: true }] },
    });
  }
}

/** Somebody may type a password in the wrong field: it must not be readable here. */
function hashOf(login: string): string {
  return createHash('sha256').update(login).digest('hex');
}
