import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { Viewer } from '@food-drive/food-drive-application';
import type { IdentifiedRequest } from '../access/access.js';

/** Who asks, in the words of the food drive. It comes from the session, never from the request. */
export const CurrentViewer = createParamDecorator(
  (_: unknown, context: ExecutionContext): Viewer => {
    const { account } = context.switchToHttp().getRequest<IdentifiedRequest>();
    if (!account) {
      throw new Error('A route that needs to know who asks cannot be public.');
    }
    return account.role.kind === 'center'
      ? { role: 'center', centerId: account.role.centerId }
      : { role: 'administrator' };
  },
);
