import type { NextFunction, Request, RequestHandler, Response } from 'express';
import type { RequestContext } from '../services/auth.service.js';
import type { AuthenticatedRequest } from '../types/contracts.js';

export interface SuccessResponseOptions {
  statusCode?: number;
  message?: string;
  meta?: Record<string, unknown>;
}

/**
 * Sends a standardized API success envelope matching API_CONTRACT.md.
 */
export function sendSuccess<T>(
  res: Response,
  data: T,
  options: SuccessResponseOptions = {}
): void {
  const { statusCode = 200, message, meta } = options;
  const payload: {
    success: true;
    message?: string;
    data: T;
    meta?: Record<string, unknown>;
  } = {
    success: true,
    data,
  };

  if (message) {
    payload.message = message;
  }
  if (meta) {
    payload.meta = meta;
  }

  res.status(statusCode).json(payload);
}

/**
 * Wraps async route handlers so rejected promises forward cleanly to Express error middleware.
 */
export function asyncHandler(
  fn: (req: AuthenticatedRequest, res: Response, next: NextFunction) => Promise<unknown> | unknown
): RequestHandler {
  return (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req as AuthenticatedRequest, res, next)).catch(next);
  };
}

/**
 * Extracts client IP and user-agent metadata for HIPAA audit logging and token tracking.
 */
export function getRequestContext(req: Request): RequestContext {
  return {
    ipAddress: req.ip || req.socket.remoteAddress || undefined,
    userAgent: req.get('user-agent') || undefined,
  };
}

/**
 * Safely reads a single string route parameter under @types/express v5 types.
 */
export function getParam(req: Request, key: string): string {
  const value = req.params[key];
  return Array.isArray(value) ? value[0] ?? '' : value ?? '';
}
