import { Router } from 'express';
import {
  getMyPatientProfile,
  getPatientRecords,
  updateMyPatientProfile,
} from '../controllers/patient.controller.js';
import { requireAuth, requireRole } from '../middleware/auth.middleware.js';
import { validateRequest } from '../middleware/validate.middleware.js';
import { asyncHandler } from '../utils/http.js';
import { patientIdParamSchema, updatePatientProfileSchema } from '../validators/schemas.js';

export const patientRouter = Router();

patientRouter.get('/me', requireAuth, requireRole(['patient']), asyncHandler(getMyPatientProfile));

patientRouter.put(
  '/me',
  requireAuth,
  requireRole(['patient']),
  validateRequest({ body: updatePatientProfileSchema }),
  asyncHandler(updateMyPatientProfile)
);

patientRouter.get(
  '/:patientId/records',
  requireAuth,
  requireRole(['patient', 'doctor', 'admin']),
  validateRequest({ params: patientIdParamSchema }),
  asyncHandler(getPatientRecords)
);
