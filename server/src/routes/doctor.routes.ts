import { Router } from 'express';
import {
  getDoctorById,
  getDoctorSlots,
  getMyAnalytics,
  listDoctors,
  updateMyProfile,
  updateMySchedule,
} from '../controllers/doctor.controller.js';
import { optionalAuth, requireAuth, requireRole } from '../middleware/auth.middleware.js';
import { validateRequest } from '../middleware/validate.middleware.js';
import { asyncHandler } from '../utils/http.js';
import {
  doctorSlotsQuerySchema,
  idParamSchema,
  listDoctorsQuerySchema,
  updateDoctorProfileSchema,
  updateDoctorScheduleSchema,
} from '../validators/schemas.js';

export const doctorRouter = Router();

doctorRouter.get(
  '/me/analytics',
  requireAuth,
  requireRole(['doctor']),
  asyncHandler(getMyAnalytics)
);

doctorRouter.put(
  '/me/schedule',
  requireAuth,
  requireRole(['doctor']),
  validateRequest({ body: updateDoctorScheduleSchema }),
  asyncHandler(updateMySchedule)
);

doctorRouter.patch(
  '/me/profile',
  requireAuth,
  requireRole(['doctor']),
  validateRequest({ body: updateDoctorProfileSchema }),
  asyncHandler(updateMyProfile)
);

doctorRouter.get('/', validateRequest({ query: listDoctorsQuerySchema }), asyncHandler(listDoctors));

doctorRouter.get('/:id', validateRequest({ params: idParamSchema }), asyncHandler(getDoctorById));

doctorRouter.get(
  '/:id/slots',
  optionalAuth,
  validateRequest({ params: idParamSchema, query: doctorSlotsQuerySchema }),
  asyncHandler(getDoctorSlots)
);
