import {
  BadRequestException,
  PayloadTooLargeException,
  UnsupportedMediaTypeException,
} from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { NextFunction, Request, Response } from 'express';
import { refuseForgedRequest } from './forged-request.js';

/** Far more than the longest weighing, far less than what could fill the memory. */
const LARGEST_REQUEST = 50 * 1024;

const HEADERS = {
  // The answers hold the data of the association: no browser or proxy keeps them.
  'Cache-Control': 'no-store',
  // The API only sends data: a browser must never show it as a page, or in one.
  'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'",
  'Cross-Origin-Resource-Policy': 'same-origin',
  'Referrer-Policy': 'no-referrer',
  'Strict-Transport-Security': 'max-age=31536000',
  'X-Content-Type-Options': 'nosniff',
};

/** What protects every route. The headers come first: a refusal carries them too. */
export function protect(api: NestExpressApplication, publicOrigin: string): void {
  api.disable('x-powered-by');
  api.use((_request: Request, response: Response, next: NextFunction) => {
    response.set(HEADERS);
    next();
  });
  api.use(refuseForgedRequest(publicOrigin));
  api.use(refuseCharacterZero);
  api.use(refuseUnreadableBody);
  api.useBodyParser('json', { limit: LARGEST_REQUEST });
}

/** PostgreSQL cannot keep this character: the answer would look like a crash. */
function refuseCharacterZero(request: Request, _response: Response, next: NextFunction): void {
  if (request.path.includes('%00')) {
    throw new BadRequestException();
  }
  next();
}

/**
 * Nothing is read yet. A body that says it is too large is refused whatever its type, then
 * one that is not JSON. The JSON parser counts what arrives, in case the size is hidden.
 */
function refuseUnreadableBody(request: Request, _response: Response, next: NextFunction): void {
  const announced = Number(request.get('content-length') ?? 0);
  if (announced > LARGEST_REQUEST) {
    throw new PayloadTooLargeException();
  }
  const hasBody = announced > 0 || request.get('transfer-encoding') !== undefined;
  if (hasBody && !request.is('application/json')) {
    throw new UnsupportedMediaTypeException();
  }
  next();
}
