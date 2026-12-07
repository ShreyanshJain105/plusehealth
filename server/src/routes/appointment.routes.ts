import { Router } from 'express';
import {
  approveAppointment,
  cancelAppointment,
  completeAppointment,
  createAppointment,
  getAppointment,
  holdSlot,
  listAppointments,
  rescheduleAppointmentHandler,
  reviewAppointmentHandler,
  updateMeetingLinkHandler,
} from '../controllers/appointment.controller.js';
import { requireAuth, requireRole } from '../middleware/auth.middleware.js';
import { validateRequest } from '../middleware/validate.middleware.js';
import { asyncHandler } from '../utils/http.js';
import {
  appointmentNotesBodySchema,
  bookAppointmentSchema,
  cancelAppointmentSchema,
  holdAppointmentSchema,
  idParamSchema,
  listAppointmentsQuerySchema,
  rescheduleAppointmentSchema,
  submitAppointmentReviewSchema,
  updateMeetingLinkSchema,
} from '../validators/schemas.js';

export const appointmentRouter = Router();

appointmentRouter.use(requireAuth);

appointmentRouter.post(
  '/hold',
  requireRole(['patient']),
  validateRequest({ body: holdAppointmentSchema }),
  asyncHandler(holdSlot)
);

appointmentRouter.post(
  '/',
  requireRole(['patient']),
  validateRequest({ body: bookAppointmentSchema }),
  asyncHandler(createAppointment)
);

appointmentRouter.get(
  '/',
  validateRequest({ query: listAppointmentsQuerySchema }),
  asyncHandler(listAppointments)
);

appointmentRouter.get('/:id', validateRequest({ params: idParamSchema }), asyncHandler(getAppointment));

appointmentRouter.patch(
  '/:id/approve',
  requireRole(['doctor', 'admin']),
  validateRequest({ params: idParamSchema, body: appointmentNotesBodySchema }),
  asyncHandler(approveAppointment)
);

appointmentRouter.patch(
  '/:id/complete',
  requireRole(['doctor', 'admin']),
  validateRequest({ params: idParamSchema, body: appointmentNotesBodySchema }),
  asyncHandler(completeAppointment)
);

appointmentRouter.patch(
  '/:id/cancel',
  validateRequest({ params: idParamSchema, body: cancelAppointmentSchema }),
  asyncHandler(cancelAppointment)
);

appointmentRouter.patch(
  '/:id/reschedule',
  validateRequest({ params: idParamSchema, body: rescheduleAppointmentSchema }),
  asyncHandler(rescheduleAppointmentHandler)
);

appointmentRouter.post(
  '/:id/review',
  requireRole(['patient']),
  validateRequest({ params: idParamSchema, body: submitAppointmentReviewSchema }),
  asyncHandler(reviewAppointmentHandler)
);

appointmentRouter.patch(
  '/:id/meeting-link',
  requireRole(['doctor', 'admin']),
  validateRequest({ params: idParamSchema, body: updateMeetingLinkSchema }),
  asyncHandler(updateMeetingLinkHandler)
);
