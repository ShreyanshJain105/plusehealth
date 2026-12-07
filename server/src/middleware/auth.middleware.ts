import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { AppError } from '../config/db.js';
import { verifyAccessToken } from '../services/auth.service.js';
import type { AuthenticatedRequest, UserRole } from '../types/contracts.js';

function extractAccessToken(req: Request): string | null {
  const cookieToken = req.cookies?.accessToken;
  if (typeof cookieToken === 'string' && cookieToken.trim().length > 0) {
    return cookieToken.trim();
  }

  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string') {
    const match = /^Bearer\s+(.+)$/i.exec(authHeader.trim());
    if (match?.[1]) {
      return match[1].trim();
    }
  }

  return null;
}

/**
 * Enforces valid JWT access authentication via HttpOnly cookie or Bearer header.
 */
export const requireAuth: RequestHandler = (req: Request, _res: Response, next: NextFunction) => {
  try {
    const token = extractAccessToken(req);
    if (!token) {
      throw new AppError('Authentication required.', 401, 'UNAUTHORIZED');
    }
    const actor = verifyAccessToken(token);
    (req as AuthenticatedRequest).auth = actor;
    next();
  } catch (err) {
    next(err);
  }
};

/**
 * Hydrates req.auth if a valid access token is present, without blocking anonymous requests.
 */
export const optionalAuth: RequestHandler = (req: Request, _res: Response, next: NextFunction) => {
  const token = extractAccessToken(req);
  if (!token) {
    next();
    return;
  }

  try {
    const actor = verifyAccessToken(token);
    (req as AuthenticatedRequest).auth = actor;
  } catch {
    // Public routes should still proceed if an expired/stale token is attached
  }
  next();
};

/**
 * Enforces role-based access control on authenticated actors.
 */
export function requireRole(allowedRoles: UserRole[]): RequestHandler {
  return (req: Request, _res: Response, next: NextFunction) => {
    const actor = (req as AuthenticatedRequest).auth;
    if (!actor) {
      next(new AppError('Authentication required.', 401, 'UNAUTHORIZED'));
      return;
    }

    if (!allowedRoles.includes(actor.role)) {
      next(
        new AppError(
          `Access denied: requires role ${allowedRoles.join(' or ')}.`,
          403,
          'FORBIDDEN'
        )
      );
      return;
    }

    next();
  };
}
