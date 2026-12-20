import { type ArgumentsHost, Catch, type ExceptionFilter, HttpException, HttpStatus, Logger } from '@nestjs/common';
import type { Response } from 'express';

/** A short code for each status, used when an error has no code of its own. */
const CODES: Record<number, string> = {
  400: 'BAD_REQUEST',
  401: 'NOT_LOGGED_IN',
  403: 'NOT_ALLOWED',
  404: 'NOT_FOUND',
  409: 'CONFLICT',
  413: 'TOO_LARGE',
  429: 'TOO_MANY_REQUESTS',
};

/**
 * One place that turns every error into the same JSON: { code, message, field? }.
 * - Our own errors ({ code, message }) pass through as they are.
 * - NestJS's built-in errors (404 for an unknown URL, 429 from the rate limit) get a code and a plain message.
 * - Anything unexpected becomes 500 with a safe message. The details go to the log, never to the browser.
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger('Error');

  catch(exception: unknown, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse<Response>();

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const body = exception.getResponse();

      // Our own error, or a report like the health check's: send it unchanged.
      if (typeof body === 'object' && body !== null && !('statusCode' in body)) {
        res.status(status).json(body);
        return;
      }

      // NestJS's default shape { statusCode, message, error } → ours.
      const raw = typeof body === 'string' ? body : (body as { message?: unknown }).message;
      const message =
        status === 429 ? 'Too many tries. Wait a minute and try again.'
        : status === 404 ? 'This address does not exist.'
        : status === 413 ? 'This file is too big. Use a photo under 2 MB.'
        : status === 400 && typeof raw === 'string' && raw.includes('JSON') ? 'The request body is not valid JSON.'
        : typeof raw === 'string' ? raw
        : 'Something is wrong with the request.';
      res.status(status).json({ code: CODES[status] ?? 'ERROR', message });
      return;
    }

    // A bug or a database problem. Log everything, tell the browser nothing private.
    this.logger.error(exception instanceof Error ? exception.stack : String(exception));
    res.status(HttpStatus.INTERNAL_SERVER_ERROR).json({ code: 'SERVER_ERROR', message: 'Something went wrong. Try again.' });
  }
}
