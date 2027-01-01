import { randomUUID } from 'node:crypto';
import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  Logger,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { DomainError } from '@food-drive/shared-domain';
import { describeCrash } from './describe-crash.js';
import { statusOfRefusal } from './status-of-refusal.js';

/** The only shape of an error. The screens translate the code. */
export interface ErrorBody {
  code: string;
  /** Only for a crash: finds its details in the log of the server. */
  errorId?: string;
}

const CODE_OF_STATUS: Record<number, string> = {
  400: 'request-invalid',
  401: 'not-signed-in',
  403: 'not-allowed',
  404: 'not-found',
  409: 'account-changed',
  413: 'request-too-large',
  415: 'content-type-unsupported',
  503: 'service-unavailable',
};

/** Turns everything that goes wrong into the same answer, without any inner detail. */
@Catch()
export class ErrorFilter implements ExceptionFilter {
  private readonly logger = new Logger('Error');

  catch(error: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const response = http.getResponse<Response>();
    const { status, body } = this.answerTo(error, http.getRequest<Request>());
    if (response.headersSent) {
      // Too late to say it: cutting the answer is the only honest way out.
      response.destroy();
      return;
    }
    response.status(status).json(body);
  }

  private answerTo(error: unknown, request: Request): { status: number; body: ErrorBody } {
    if (error instanceof DomainError) {
      return { status: statusOfRefusal(error.code), body: { code: error.code } };
    }
    const status = statusOfHttpError(error);
    const code = status === undefined ? undefined : CODE_OF_STATUS[status];
    if (status !== undefined && code !== undefined) {
      return { status, body: { code } };
    }
    const errorId = randomUUID();
    // The path only: an address may carry personal data after the question mark.
    this.logger.error(`${errorId} ${request.method} ${request.path}`, describeCrash(error));
    return { status: 500, body: { code: 'internal-error', errorId } };
  }
}

/** The errors of NestJS, and those that Express marks as safe to show. */
function statusOfHttpError(error: unknown): number | undefined {
  if (error instanceof HttpException) {
    return error.getStatus();
  }
  if (error instanceof Error && 'expose' in error && error.expose === true && 'status' in error) {
    return Number(error.status);
  }
  return undefined;
}
