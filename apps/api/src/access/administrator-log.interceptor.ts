import {
  type CallHandler,
  type ExecutionContext,
  Inject,
  type NestInterceptor,
} from '@nestjs/common';
import { RecordSecurityEvent } from '@food-drive/identity-application';
import { READING } from '../forged-request.js';
import { networkOf } from '../session/network-of.js';
import type { IdentifiedRequest } from './access.js';

/**
 * Writes down what the administrator asks for, before it is done: an action that cannot be
 * written down does not happen. The history of the food drive says what came of it.
 */
export class AdministratorLogInterceptor implements NestInterceptor {
  constructor(@Inject(RecordSecurityEvent) private readonly record: RecordSecurityEvent) {}

  async intercept(context: ExecutionContext, next: CallHandler) {
    const { account, ip, method, path } = context.switchToHttp().getRequest<IdentifiedRequest>();
    if (account?.role.kind === 'administrator' && !READING.includes(method)) {
      await this.record.execute({
        type: 'administrator-acted',
        address: networkOf(ip),
        accountId: account.accountId,
        // The path only: the body and the question mark may carry a name.
        action: `${method} ${path}`,
      });
    }
    return next.handle();
  }
}
