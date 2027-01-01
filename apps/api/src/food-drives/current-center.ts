import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { IdentifiedRequest } from '../access/access.js';

export interface SignedInCenter {
  centerId: string;
  accountId: string;
}

/** The center that acts. It comes from the session, never from the request. */
export const CurrentCenter = createParamDecorator(
  (_: unknown, context: ExecutionContext): SignedInCenter => {
    const { account } = context.switchToHttp().getRequest<IdentifiedRequest>();
    if (account?.role.kind !== 'center') {
      throw new Error('A route that acts for a center is only open to centers.');
    }
    return { centerId: account.role.centerId, accountId: account.accountId };
  },
);
