import { createParamDecorator, type ExecutionContext, SetMetadata } from '@nestjs/common';
import type { SignedInAccount } from '@food-drive/identity-application';
import type { Request } from 'express';

export const ACCESS = 'access';
export type Access = 'public' | 'signed-in';

/** Opens a route to everybody, signed in or not. */
export const Public = () => SetMetadata(ACCESS, 'public' satisfies Access);

/** Opens a route to every account. */
export const SignedIn = () => SetMetadata(ACCESS, 'signed-in' satisfies Access);

/** A request once the guard knows who sends it. */
export type IdentifiedRequest = Request & { account?: SignedInAccount };

/** The account that sends the request. It comes from the session, never from the request. */
export const CurrentAccount = createParamDecorator(
  (_: unknown, context: ExecutionContext): SignedInAccount | undefined =>
    context.switchToHttp().getRequest<IdentifiedRequest>().account,
);
