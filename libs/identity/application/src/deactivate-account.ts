import { DomainError } from '@food-drive/shared-domain';
import type { AccountRepository } from './account.repository.js';

/** The sessions of the account stop working at once: every request looks at the account. */
export class DeactivateAccount {
  constructor(private readonly accounts: AccountRepository) {}

  async execute(accountId: string): Promise<void> {
    const account = await this.accounts.findById(accountId);
    if (!account) {
      throw new DomainError('account-not-found', `There is no account "${accountId}".`);
    }
    account.deactivate();
    await this.accounts.save(account);
  }
}
