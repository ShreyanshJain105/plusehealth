import type { CookieOptions, Response } from 'express';
import { AppError } from '../config/db.js';
import { env } from '../config/env.js';
import {
  changeUserPassword,
  confirmPasswordReset,
  getCurrentUserSession,
  listActiveSessions,
  loginUser,
  logoutSession,
  requestPasswordReset,
  revokeOtherSessions,
  rotateRefreshToken,
  signupUser,
  updateUserAccountProfile,
  type AuthTokenPair,
} from '../services/auth.service.js';
import type { AuthenticatedRequest } from '../types/contracts.js';
import { getRequestContext, sendSuccess } from '../utils/http.js';

function resolveCookieSameSite(): 'lax' | 'strict' | 'none' {
  if (env.COOKIE_SAME_SITE) {
    return env.COOKIE_SAME_SITE;
  }
  const hasRemoteClientUrl = /^https:\/\//i.test(env.CLIENT_URL) && !env.SERVE_CLIENT;
  if (env.NODE_ENV === 'production' && env.COOKIE_SECURE && hasRemoteClientUrl) {
    return 'none';
  }
  return 'lax';
}

function buildCookieOptions(maxAgeMs?: number): CookieOptions {
  const sameSite = resolveCookieSameSite();
  const secure = sameSite === 'none' ? true : env.COOKIE_SECURE;

  return {
    httpOnly: true,
    sameSite,
    secure,
    path: '/',
    ...(maxAgeMs !== undefined ? { maxAge: maxAgeMs } : {}),
  };
}

function setAuthCookies(res: Response, tokens: AuthTokenPair): void {
  res.cookie('accessToken', tokens.accessToken, buildCookieOptions(tokens.accessMaxAgeMs));
  res.cookie('refreshToken', tokens.refreshToken, buildCookieOptions(tokens.refreshMaxAgeMs));
}

function clearAuthCookies(res: Response): void {
  res.clearCookie('accessToken', buildCookieOptions());
  res.clearCookie('refreshToken', buildCookieOptions());
}

export async function signup(req: AuthenticatedRequest, res: Response): Promise<void> {
  const result = await signupUser(req.body, getRequestContext(req));
  setAuthCookies(res, result.tokens);

  sendSuccess(
    res,
    {
      user: result.user,
      doctorProfile: result.doctorProfile,
      patientProfile: result.patientProfile,
    },
    {
      statusCode: 201,
      message: 'Account registered successfully.',
    }
  );
}

export async function login(req: AuthenticatedRequest, res: Response): Promise<void> {
  const { email, password } = req.body as { email: string; password: string };
  const result = await loginUser(email, password, getRequestContext(req));
  setAuthCookies(res, result.tokens);

  sendSuccess(res, {
    user: result.user,
    doctorProfile: result.doctorProfile,
    patientProfile: result.patientProfile,
  });
}

export async function refresh(req: AuthenticatedRequest, res: Response): Promise<void> {
  const refreshToken =
    (typeof req.cookies?.refreshToken === 'string' && req.cookies.refreshToken.trim()) || '';

  if (!refreshToken) {
    clearAuthCookies(res);
    throw new AppError('Refresh token cookie is missing.', 401, 'REFRESH_TOKEN_MISSING');
  }

  try {
    const result = await rotateRefreshToken(refreshToken, getRequestContext(req));
    setAuthCookies(res, result.tokens);

    sendSuccess(res, {
      user: result.user,
      doctorProfile: result.doctorProfile,
      patientProfile: result.patientProfile,
    });
  } catch (err) {
    clearAuthCookies(res);
    throw err;
  }
}

export async function logout(req: AuthenticatedRequest, res: Response): Promise<void> {
  const refreshToken =
    typeof req.cookies?.refreshToken === 'string' ? req.cookies.refreshToken : undefined;

  await logoutSession(refreshToken, req.auth, getRequestContext(req));
  clearAuthCookies(res);

  sendSuccess(res, { loggedOut: true });
}

export async function forgotPassword(req: AuthenticatedRequest, res: Response): Promise<void> {
  const { email } = req.body as { email: string };
  const result = await requestPasswordReset(email, getRequestContext(req));

  sendSuccess(res, {
    requested: true,
    ...result,
  });
}

export async function resetPassword(req: AuthenticatedRequest, res: Response): Promise<void> {
  const { token, newPassword } = req.body as { token: string; newPassword: string };
  await confirmPasswordReset(token, newPassword, getRequestContext(req));

  sendSuccess(res, { reset: true }, { message: 'Password updated successfully.' });
}

export async function session(req: AuthenticatedRequest, res: Response): Promise<void> {
  res.setHeader('Cache-Control', 'no-store');

  if (req.auth) {
    try {
      const bundle = await getCurrentUserSession(req.auth.userId);
      sendSuccess(res, bundle);
      return;
    } catch {
      clearAuthCookies(res);
    }
  }

  const refreshToken =
    (typeof req.cookies?.refreshToken === 'string' && req.cookies.refreshToken.trim()) || '';

  if (!refreshToken) {
    sendSuccess(res, null);
    return;
  }

  try {
    const result = await rotateRefreshToken(refreshToken, getRequestContext(req));
    setAuthCookies(res, result.tokens);
    sendSuccess(res, {
      user: result.user,
      doctorProfile: result.doctorProfile,
      patientProfile: result.patientProfile,
    });
  } catch {
    clearAuthCookies(res);
    sendSuccess(res, null);
  }
}

export async function me(req: AuthenticatedRequest, res: Response): Promise<void> {
  if (!req.auth) {
    throw new AppError('Authentication required.', 401, 'UNAUTHORIZED');
  }

  res.setHeader('Cache-Control', 'no-store');
  const current = await getCurrentUserSession(req.auth.userId);
  sendSuccess(res, current);
}

export async function updateProfile(req: AuthenticatedRequest, res: Response): Promise<void> {
  if (!req.auth) {
    throw new AppError('Authentication required.', 401, 'UNAUTHORIZED');
  }

  const updated = await updateUserAccountProfile(req.auth.userId, req.body, getRequestContext(req));
  sendSuccess(res, updated, { message: 'Profile details updated successfully.' });
}

export async function changePassword(req: AuthenticatedRequest, res: Response): Promise<void> {
  if (!req.auth) {
    throw new AppError('Authentication required.', 401, 'UNAUTHORIZED');
  }

  const { currentPassword, newPassword } = req.body as {
    currentPassword: string;
    newPassword: string;
  };
  const currentRefresh =
    typeof req.cookies?.refreshToken === 'string' ? req.cookies.refreshToken : undefined;

  const tokens = await changeUserPassword(
    req.auth.userId,
    currentPassword,
    newPassword,
    currentRefresh,
    getRequestContext(req)
  );
  setAuthCookies(res, tokens);

  sendSuccess(
    res,
    { changed: true },
    { message: 'Password updated and other sessions secured.' }
  );
}

export async function getSessions(req: AuthenticatedRequest, res: Response): Promise<void> {
  if (!req.auth) {
    throw new AppError('Authentication required.', 401, 'UNAUTHORIZED');
  }

  const currentRefresh =
    typeof req.cookies?.refreshToken === 'string' ? req.cookies.refreshToken : undefined;
  const sessions = await listActiveSessions(req.auth.userId, currentRefresh);
  sendSuccess(res, sessions);
}

export async function logoutOtherSessions(req: AuthenticatedRequest, res: Response): Promise<void> {
  if (!req.auth) {
    throw new AppError('Authentication required.', 401, 'UNAUTHORIZED');
  }

  const currentRefresh =
    typeof req.cookies?.refreshToken === 'string' ? req.cookies.refreshToken : undefined;
  const revokedCount = await revokeOtherSessions(
    req.auth.userId,
    currentRefresh,
    req.auth,
    getRequestContext(req)
  );
  sendSuccess(
    res,
    { revokedCount },
    {
      message:
        revokedCount > 0
          ? `Signed out ${revokedCount} other active session(s).`
          : 'No other active sessions found.',
    }
  );
}
