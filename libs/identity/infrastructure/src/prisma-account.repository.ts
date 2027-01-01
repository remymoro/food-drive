import type { AccountRepository } from '@food-drive/identity-application';
import {
  Account,
  type AccountSnapshot,
  type Login,
  type Role,
} from '@food-drive/identity-domain';
import { DomainError } from '@food-drive/shared-domain';
import { connectionOf, type Database, isUniqueViolation } from '@food-drive/shared-infrastructure';

type Row = Omit<AccountSnapshot, 'role'> & { role: Role['kind']; centerId: string | null };

export class PrismaAccountRepository implements AccountRepository {
  constructor(private readonly database: Database) {}

  async add(account: Account): Promise<void> {
    const row = toRow(account);
    try {
      await connectionOf(this.database).account.create({ data: row });
    } catch (error) {
      if (!isUniqueViolation(error)) {
        throw error;
      }
      if (await this.findByLogin(account.login)) {
        throw new DomainError('login-taken', 'Another account has this login.');
      }
      throw row.role === 'administrator'
        ? new DomainError('administrator-exists', 'There is already an administrator.')
        : new DomainError('center-has-account', 'This center already has its account.');
    }
  }

  async save(account: Account): Promise<void> {
    const { id, ...row } = toRow(account);
    await connectionOf(this.database).account.update({ where: { id }, data: row });
  }

  async findById(id: string): Promise<Account | undefined> {
    const row = await connectionOf(this.database).account.findUnique({ where: { id } });
    return row ? toAccount(row) : undefined;
  }

  async findByLogin(login: Login): Promise<Account | undefined> {
    const row = await connectionOf(this.database).account.findUnique({
      where: { login: login.value },
    });
    return row ? toAccount(row) : undefined;
  }
}

function toRow(account: Account): Row {
  const { role, ...row } = account.toSnapshot();
  return { ...row, role: role.kind, centerId: role.kind === 'center' ? role.centerId : null };
}

function toAccount({ role, centerId, ...row }: Row): Account {
  if (role === 'administrator') {
    return Account.restore({ ...row, role: { kind: role } });
  }
  if (centerId === null) {
    throw new Error(`The account "${row.id}" of a center has no center.`);
  }
  return Account.restore({ ...row, role: { kind: role, centerId } });
}
