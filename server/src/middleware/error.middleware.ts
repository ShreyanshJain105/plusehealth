import type { ErrorRequestHandler, NextFunction, Request, RequestHandler, Response } from 'express';
import mongoose from 'mongoose';
import { ZodError } from 'zod';
import { AppError, normalizeDatabaseError } from '../config/db.js';
import { env } from '../config/env.js';

function isMongoOrMongooseError(err: unknown): boolean {
  if (err instanceof mongoose.Error) return true;
  if (!err || typeof err !== 'object') return false;
  const candidate = err as { code?: unknown; name?: unknown };
  return (
    candidate.code === 11000 ||
    candidate.name === 'MongoServerError' ||
    candidate.name === 'MongoError'
  );
}

/**
 * Handles unmatched API routes with a standardized 404 error envelope.
 */
export const notFoundHandler: RequestHandler = (req: Request, res: Response) => {
  res.status(404).json({
    success: false,
    error: {
      code: 'ROUTE_NOT_FOUND',
      message: `Route ${req.method} ${req.originalUrl} not found.`,
    },
  });
};

/**
 * Global error handler normalizing AppError, ZodError, malformed JSON, and Mongoose errors.
 */
export const errorHandler: ErrorRequestHandler = (
  err: unknown,
  _req: Request,
  res: Response,
  next: NextFunction
) => {
  if (res.headersSent) {
    next(err);
    return;
  }

  let statusCode = 500;
  let code = 'INTERNAL_ERROR';
  let message = 'An unexpected server error occurred.';
  let details: unknown;

  if (err instanceof AppError) {
    statusCode = err.statusCode;
    code = err.code;
    message = err.message;
    details = err.details;
  } else if (err instanceof ZodError) {
    statusCode = 400;
    code = 'VALIDATION_ERROR';
    details = err.issues.map((issue) => ({
      path: issue.path.join('.'),
      message: issue.message,
      code: issue.code,
    }));
    message = err.issues[0]?.message || 'Request validation failed.';
  } else if (err instanceof SyntaxError && 'body' in err) {
    statusCode = 400;
    code = 'INVALID_JSON';
    message = 'Malformed JSON request body.';
  } else if (isMongoOrMongooseError(err)) {
    const dbErr = normalizeDatabaseError(err);
    statusCode = dbErr.statusCode;
    code = dbErr.code;
    message = dbErr.message;
    details = dbErr.details;
  } else if (err instanceof Error) {
    if (env.NODE_ENV !== 'production') {
      message = err.message || message;
    }
  }

  if (statusCode >= 500 && env.NODE_ENV !== 'test') {
    console.error('[API Error]', err);
  }

  const errorPayload: {
    code: string;
    message: string;
    details?: unknown;
  } = {
    code,
    message,
  };

  if (details !== undefined) {
    errorPayload.details = details;
  }

  res.status(statusCode).json({
    success: false,
    error: errorPayload,
  });
};
