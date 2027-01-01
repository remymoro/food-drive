import type { AccountRepository } from '@food-drive/identity-application';
import { Account, type Login } from '@food-drive/identity-domain';
import { DomainError } from '@food-drive/shared-domain';
import { connectionOf, type Database, isUniqueViolation } from '@food-drive/shared-infrastructure';

export class PrismaAccountRepository implements AccountRepository {
  constructor(private readonly database: Database) {}

  async add(account: Account): Promise<void> {
    try {
      await connectionOf(this.database).account.create({ data: account.toSnapshot() });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new DomainError('login-taken', 'Another account has this login.');
      }
      throw error;
    }
  }

  async save(account: Account): Promise<void> {
    const { id, ...row } = account.toSnapshot();
    await connectionOf(this.database).account.update({ where: { id }, data: row });
  }

  async findById(id: string): Promise<Account | undefined> {
    const row = await connectionOf(this.database).account.findUnique({ where: { id } });
    return row ? Account.restore(row) : undefined;
  }

  async findByLogin(login: Login): Promise<Account | undefined> {
    const row = await connectionOf(this.database).account.findUnique({
      where: { login: login.value },
    });
    return row ? Account.restore(row) : undefined;
  }
}
