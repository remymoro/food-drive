import { createHash } from 'node:crypto';
import type { SignInAttempt, SignInAttemptRepository } from '@food-drive/identity-application';
import type { RecentAttempts } from '@food-drive/identity-domain';
import { connectionOf, type Database } from '@food-drive/shared-infrastructure';

export class PrismaSignInAttemptRepository implements SignInAttemptRepository {
  constructor(private readonly database: Database) {}

  async add({ id, login, address, at }: SignInAttempt): Promise<void> {
    await connectionOf(this.database).signInAttempt.create({
      data: { id, loginHash: hashOf(login), address, at },
    });
  }

  async countLike({ login, address }: SignInAttempt, since: Date): Promise<RecentAttempts> {
    const attempts = connectionOf(this.database).signInAttempt;
    const recent = { at: { gte: since } };
    const sameLogin = { loginHash: hashOf(login) };
    return {
      sameLoginAndAddress: await attempts.count({ where: { ...recent, ...sameLogin, address } }),
      sameAddress: await attempts.count({ where: { ...recent, address } }),
      sameLogin: await attempts.count({ where: { ...recent, ...sameLogin } }),
    };
  }

  async remove(id: string): Promise<void> {
    await connectionOf(this.database).signInAttempt.deleteMany({ where: { id } });
  }

  async removeLike({ login, address }: SignInAttempt): Promise<void> {
    await connectionOf(this.database).signInAttempt.deleteMany({
      where: { loginHash: hashOf(login), address },
    });
  }

  async removeBefore(instant: Date): Promise<void> {
    await connectionOf(this.database).signInAttempt.deleteMany({
      where: { at: { lt: instant } },
    });
  }
}

/** Somebody may type a password in the wrong field: it must not be readable here. */
function hashOf(login: string): string {
  return createHash('sha256').update(login).digest('hex');
}
