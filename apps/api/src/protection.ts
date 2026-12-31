import type { NestExpressApplication } from '@nestjs/platform-express';
import type { NextFunction, Request, Response } from 'express';

/** Far more than the longest weighing, far less than what could fill the memory. */
const LARGEST_REQUEST = '50kb';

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
export function protect(api: NestExpressApplication): void {
  api.disable('x-powered-by');
  api.use((_request: Request, response: Response, next: NextFunction) => {
    response.set(HEADERS);
    next();
  });
  api.useBodyParser('json', { limit: LARGEST_REQUEST });
}
