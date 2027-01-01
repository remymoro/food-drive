import {
  type CanActivate,
  ConflictException,
  type ExecutionContext,
  ForbiddenException,
  Inject,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Identify } from '@food-drive/identity-application';
import { ACCOUNT_HEADER } from '@food-drive/identity-contract';
import { readSessionToken } from '../session/session-cookie.js';
import { ACCESS, type Access, type IdentifiedRequest } from './access.js';

/** Runs before every route: forgetting to open one is safe, forgetting to close one is not. */
export class ClosedByDefaultGuard implements CanActivate {
  constructor(
    @Inject(Reflector) private readonly reflector: Reflector,
    @Inject(Identify) private readonly identify: Identify,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const access = this.reflector.get<Access | undefined>(ACCESS, context.getHandler());
    if (access === 'public') {
      return true;
    }
    const request = context.switchToHttp().getRequest<IdentifiedRequest>();
    const token = readSessionToken(request.headers.cookie);
    const account = token === undefined ? undefined : await this.identify.execute(token);
    if (!account) {
      throw new UnauthorizedException();
    }
    // The screen shows somebody else: what was asked was not meant for this account.
    const onScreen = request.get(ACCOUNT_HEADER);
    if (onScreen !== undefined && onScreen !== account.accountId) {
      throw new ConflictException();
    }
    if (access !== 'signed-in' && access !== account.role.kind) {
      throw new ForbiddenException();
    }
    request.account = account;
    return true;
  }
}
