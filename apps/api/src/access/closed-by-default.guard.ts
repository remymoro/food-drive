import {
  type CanActivate,
  type ExecutionContext,
  Inject,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { IS_PUBLIC } from './public.js';

/** Runs before every route: forgetting to open one is safe, forgetting to close one is not. */
export class ClosedByDefaultGuard implements CanActivate {
  constructor(@Inject(Reflector) private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    if (this.reflector.get<boolean | undefined>(IS_PUBLIC, context.getHandler()) !== true) {
      throw new UnauthorizedException();
    }
    return true;
  }
}
