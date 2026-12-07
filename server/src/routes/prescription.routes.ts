import { Router } from 'express';
import {
  createPrescription,
  downloadPrescriptionPdf,
  getPrescription,
  listPrescriptions,
} from '../controllers/prescription.controller.js';
import { requireAuth, requireRole } from '../middleware/auth.middleware.js';
import { validateRequest } from '../middleware/validate.middleware.js';
import { asyncHandler } from '../utils/http.js';
import {
  createPrescriptionSchema,
  idParamSchema,
  listPrescriptionsQuerySchema,
  prescriptionPdfQuerySchema,
} from '../validators/schemas.js';

export const prescriptionRouter = Router();

prescriptionRouter.use(requireAuth);

prescriptionRouter.post(
  '/',
  requireRole(['doctor', 'admin']),
  validateRequest({ body: createPrescriptionSchema }),
  asyncHandler(createPrescription)
);

prescriptionRouter.get(
  '/',
  validateRequest({ query: listPrescriptionsQuerySchema }),
  asyncHandler(listPrescriptions)
);

prescriptionRouter.get('/:id', validateRequest({ params: idParamSchema }), asyncHandler(getPrescription));

prescriptionRouter.get(
  '/:id/pdf',
  validateRequest({ params: idParamSchema, query: prescriptionPdfQuerySchema }),
  asyncHandler(downloadPrescriptionPdf)
);
