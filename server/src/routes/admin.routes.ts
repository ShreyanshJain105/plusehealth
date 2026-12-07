import { Router } from 'express';
import {
  getAdminMetrics,
  listAdminDoctors,
  listAuditLogs,
  verifyDoctor,
} from '../controllers/admin.controller.js';
import { requireAuth, requireRole } from '../middleware/auth.middleware.js';
import { validateRequest } from '../middleware/validate.middleware.js';
import { asyncHandler } from '../utils/http.js';
import {
  adminDoctorsQuerySchema,
  auditLogsQuerySchema,
  idParamSchema,
  verifyDoctorSchema,
} from '../validators/schemas.js';

export const adminRouter = Router();

adminRouter.use(requireAuth, requireRole(['admin']));

adminRouter.get('/metrics', asyncHandler(getAdminMetrics));

adminRouter.get(
  '/doctors',
  validateRequest({ query: adminDoctorsQuerySchema }),
  asyncHandler(listAdminDoctors)
);

adminRouter.patch(
  '/doctors/:id/verify',
  validateRequest({ params: idParamSchema, body: verifyDoctorSchema }),
  asyncHandler(verifyDoctor)
);

adminRouter.get(
  '/audit-logs',
  validateRequest({ query: auditLogsQuerySchema }),
  asyncHandler(listAuditLogs)
);
