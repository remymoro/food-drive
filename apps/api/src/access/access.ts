import { createParamDecorator, type ExecutionContext, SetMetadata } from '@nestjs/common';
import type { SignedInAccount } from '@food-drive/identity-application';
import type { Role } from '@food-drive/identity-domain';
import type { Request } from 'express';

export const ACCESS = 'access';
export type Access = 'public' | 'signed-in' | Role['kind'];

const allow = (access: Access) => SetMetadata(ACCESS, access);

/** Opens a route to everybody, signed in or not. */
export const Public = () => allow('public');

/** Opens a route to every account. */
export const SignedIn = () => allow('signed-in');

/** Opens a route to the administrator alone. */
export const ForAdministrator = () => allow('administrator');

/** Opens a route to the centers alone. Each one still only sees what is its own. */
export const ForCenter = () => allow('center');

/** A request once the guard knows who sends it. */
export type IdentifiedRequest = Request & { account?: SignedInAccount };

/** The account that sends the request. It comes from the session, never from the request. */
export const CurrentAccount = createParamDecorator(
  (_: unknown, context: ExecutionContext): SignedInAccount | undefined =>
    context.switchToHttp().getRequest<IdentifiedRequest>().account,
);
