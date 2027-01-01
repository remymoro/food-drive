import {
  type CallHandler,
  type ExecutionContext,
  Inject,
  type NestInterceptor,
} from '@nestjs/common';
import { RecordSecurityEvent } from '@food-drive/identity-application';
import { READING } from '../forged-request.js';
import { isId } from '../id.js';
import { networkOf } from '../session/network-of.js';
import type { IdentifiedRequest } from './access.js';

/**
 * Writes down what the administrator asks for, before it is done: an action that cannot be
 * written down does not happen. The history of the food drive says what came of it.
 */
export class AdministratorLogInterceptor implements NestInterceptor {
  constructor(@Inject(RecordSecurityEvent) private readonly record: RecordSecurityEvent) {}

  async intercept(context: ExecutionContext, next: CallHandler) {
    const request = context.switchToHttp().getRequest<IdentifiedRequest>();
    const { account, ip, method } = request;
    if (account?.role.kind === 'administrator' && !READING.includes(method)) {
      await this.record.execute({
        type: 'administrator-acted',
        address: networkOf(ip),
        accountId: account.accountId,
        action: `${method} ${pathOf(request)}`,
      });
    }
    return next.handle();
  }
}

/** The path as the route declares it, with the ids. A name put in the address stays out. */
function pathOf({ route, params }: IdentifiedRequest): string {
  const { path } = route as { path: string };
  return path.replace(/:(\w+)/g, (name, key: string) => {
    const value = String(params[key]);
    return isId(value) ? value : name;
  });
}
