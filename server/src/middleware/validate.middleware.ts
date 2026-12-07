import type { NextFunction, Request, RequestHandler, Response } from 'express';
import type { ZodTypeAny } from 'zod';
import { AppError } from '../config/db.js';

export interface ValidationSchemas {
  body?: ZodTypeAny;
  query?: ZodTypeAny;
  params?: ZodTypeAny;
}

interface ValidationIssueDetail {
  location: 'body' | 'query' | 'params';
  path: string;
  message: string;
}

function replaceObjectKeysInPlace(
  target: Record<string, unknown>,
  source: Record<string, unknown>
): void {
  for (const key of Object.keys(target)) {
    delete target[key];
  }
  Object.assign(target, source);
}

/**
 * Validates request params, query, and body against Zod schemas and forwards
 * a standardized 400 VALIDATION_ERROR on failure.
 */
export function validateRequest(schemas: ValidationSchemas): RequestHandler {
  return (req: Request, _res: Response, next: NextFunction) => {
    const details: ValidationIssueDetail[] = [];

    if (schemas.params) {
      const parsed = schemas.params.safeParse(req.params);
      if (!parsed.success) {
        for (const issue of parsed.error.issues) {
          details.push({
            location: 'params',
            path: issue.path.join('.'),
            message: issue.message,
          });
        }
      } else if (parsed.data && typeof parsed.data === 'object') {
        replaceObjectKeysInPlace(
          req.params as Record<string, unknown>,
          parsed.data as Record<string, unknown>
        );
      }
    }

    if (schemas.query) {
      const parsed = schemas.query.safeParse(req.query);
      if (!parsed.success) {
        for (const issue of parsed.error.issues) {
          details.push({
            location: 'query',
            path: issue.path.join('.'),
            message: issue.message,
          });
        }
      } else if (parsed.data && typeof parsed.data === 'object') {
        replaceObjectKeysInPlace(
          req.query as Record<string, unknown>,
          parsed.data as Record<string, unknown>
        );
      }
    }

    if (schemas.body) {
      const parsed = schemas.body.safeParse(req.body);
      if (!parsed.success) {
        for (const issue of parsed.error.issues) {
          details.push({
            location: 'body',
            path: issue.path.join('.'),
            message: issue.message,
          });
        }
      } else {
        req.body = parsed.data;
      }
    }

    if (details.length > 0) {
      const primaryMessage = details[0]?.message || 'Request validation failed.';
      next(new AppError(primaryMessage, 400, 'VALIDATION_ERROR', details));
      return;
    }

    next();
  };
}
