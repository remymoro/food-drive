import { ForbiddenException } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';

/** These never change anything: another site may ask, but it cannot read the answer. */
const READING = ['GET', 'HEAD', 'OPTIONS'];

/**
 * A page of another site can make a browser send us a request. The browser says where it
 * comes from, and no page can change that. The cookie already stays behind in that case:
 * this is a second lock, which also covers signing in.
 */
export function refuseForgedRequest(request: Request, _response: Response, next: NextFunction) {
  if (!READING.includes(request.method) && !comesFromUs(request)) {
    throw new ForbiddenException();
  }
  next();
}

function comesFromUs(request: Request): boolean {
  const site = request.get('sec-fetch-site');
  if (site !== undefined) {
    return site === 'same-origin' || site === 'none';
  }
  const origin = request.get('origin');
  if (origin === undefined) {
    // Every browser sends one of the two: this is a tool, which nobody can trick.
    return true;
  }
  return URL.canParse(origin) && new URL(origin).host === request.get('host');
}
