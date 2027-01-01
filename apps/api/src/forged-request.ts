import { ForbiddenException } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';

/** These never change anything: another site may ask, but it cannot read the answer. */
export const READING = ['GET', 'HEAD', 'OPTIONS'];

/**
 * A page of another site can make a browser send us a request. The browser says where it
 * comes from, and no page can change that. The cookie already stays behind in that case:
 * this is a second lock, which also covers signing in.
 *
 * @param publicOrigin the address of our own pages: protocol, name and port
 */
export function refuseForgedRequest(publicOrigin: string) {
  return (request: Request, _response: Response, next: NextFunction): void => {
    if (!READING.includes(request.method) && !comesFrom(publicOrigin, request)) {
      throw new ForbiddenException();
    }
    next();
  };
}

function comesFrom(publicOrigin: string, request: Request): boolean {
  const site = request.get('sec-fetch-site');
  if (site !== undefined) {
    return site === 'same-origin' || site === 'none';
  }
  // Every browser sends one of the two. Without any, this is a tool, which nobody can trick.
  // The origin is compared with our setting, never with what the request says of our name.
  const origin = request.get('origin');
  return origin === undefined || origin === publicOrigin;
}
