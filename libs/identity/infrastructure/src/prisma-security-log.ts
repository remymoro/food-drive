import type { SecurityEvent, SecurityLog } from '@food-drive/identity-application';
import { connectionOf, type Database, type Prisma } from '@food-drive/shared-infrastructure';

/** An enum of the database has no hyphen. */
const COLUMN_TYPE = {
  'signed-in': 'signed_in',
  'sign-in-refused': 'sign_in_refused',
  'administrator-acted': 'administrator_acted',
} as const satisfies Record<
  SecurityEvent['type'],
  Prisma.SecurityEventGetPayload<object>['type']
>;

export class PrismaSecurityLog implements SecurityLog {
  constructor(private readonly database: Database) {}

  async add({ type, ...event }: SecurityEvent): Promise<void> {
    await connectionOf(this.database).securityEvent.create({
      data: { ...event, type: COLUMN_TYPE[type] },
    });
  }

  async removeBefore(instant: Date): Promise<void> {
    await connectionOf(this.database).securityEvent.deleteMany({
      where: { at: { lt: instant } },
    });
  }
}
