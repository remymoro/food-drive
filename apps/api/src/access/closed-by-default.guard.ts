import {
  type CanActivate,
  type ExecutionContext,
  ForbiddenException,
  Inject,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Identify } from '@food-drive/identity-application';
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
    if (access !== 'signed-in' && access !== account.role.kind) {
      throw new ForbiddenException();
    }
    request.account = account;
    return true;
  }
}
