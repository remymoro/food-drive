import { createHash } from 'node:crypto';
import type { SessionRepository } from '@food-drive/identity-application';
import { Session } from '@food-drive/identity-domain';
import { connectionOf, type Database } from '@food-drive/shared-infrastructure';

export class PrismaSessionRepository implements SessionRepository {
  constructor(private readonly database: Database) {}

  async add(token: string, { accountId, expiresAt }: Session): Promise<void> {
    await connectionOf(this.database).session.create({
      data: { tokenHash: hashOf(token), accountId, expiresAt },
    });
  }

  async find(token: string): Promise<Session | undefined> {
    const row = await connectionOf(this.database).session.findUnique({
      where: { tokenHash: hashOf(token) },
    });
    return row ? Session.restore(row) : undefined;
  }

  async remove(token: string): Promise<void> {
    await connectionOf(this.database).session.deleteMany({
      where: { tokenHash: hashOf(token) },
    });
  }

  async removeOver(now: Date): Promise<void> {
    await connectionOf(this.database).session.deleteMany({ where: { expiresAt: { lte: now } } });
  }
}

/** A quick hash is enough here: nobody can try every possible token. */
function hashOf(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}
