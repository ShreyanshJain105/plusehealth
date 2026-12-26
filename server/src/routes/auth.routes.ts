import { Router } from 'express';
import {
  changePassword,
  forgotPassword,
  getSessions,
  login,
  logout,
  logoutOtherSessions,
  me,
  refresh,
  resetPassword,
  session,
  signup,
  updateProfile,
} from '../controllers/auth.controller.js';
import { optionalAuth, requireAuth } from '../middleware/auth.middleware.js';
import { authRateLimiter } from '../middleware/rateLimit.middleware.js';
import { validateRequest } from '../middleware/validate.middleware.js';
import { asyncHandler } from '../utils/http.js';
import {
  changePasswordSchema,
  forgotPasswordSchema,
  loginSchema,
  resetPasswordSchema,
  signupSchema,
  updateAccountProfileSchema,
} from '../validators/schemas.js';

export const authRouter = Router();

authRouter.post('/signup', authRateLimiter, validateRequest({ body: signupSchema }), asyncHandler(signup));
authRouter.post('/login', authRateLimiter, validateRequest({ body: loginSchema }), asyncHandler(login));
authRouter.post('/refresh', asyncHandler(refresh));
authRouter.post('/logout', optionalAuth, asyncHandler(logout));
authRouter.post(
  '/forgot-password',
  authRateLimiter,
  validateRequest({ body: forgotPasswordSchema }),
  asyncHandler(forgotPassword)
);
authRouter.post(
  '/reset-password',
  authRateLimiter,
  validateRequest({ body: resetPasswordSchema }),
  asyncHandler(resetPassword)
);
authRouter.get('/session', optionalAuth, asyncHandler(session));
authRouter.get('/me', requireAuth, asyncHandler(me));
authRouter.patch(
  '/profile',
  requireAuth,
  validateRequest({ body: updateAccountProfileSchema }),
  asyncHandler(updateProfile)
);
authRouter.patch(
  '/change-password',
  requireAuth,
  authRateLimiter,
  validateRequest({ body: changePasswordSchema }),
  asyncHandler(changePassword)
);
authRouter.get('/sessions', requireAuth, asyncHandler(getSessions));
authRouter.post('/logout-all', requireAuth, asyncHandler(logoutOtherSessions));
