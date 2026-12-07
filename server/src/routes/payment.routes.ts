import { Router } from 'express';
import {
  confirmPaymentIntentHandler,
  createPaymentIntentHandler,
  downloadPaymentReceiptPdfHandler,
  getPaymentHandler,
  listPaymentsHandler,
} from '../controllers/payment.controller.js';
import { requireAuth, requireRole } from '../middleware/auth.middleware.js';
import { validateRequest } from '../middleware/validate.middleware.js';
import { asyncHandler } from '../utils/http.js';
import {
  confirmPaymentIntentSchema,
  createPaymentIntentSchema,
  paymentIntentParamSchema,
  prescriptionPdfQuerySchema,
} from '../validators/schemas.js';

export const paymentRouter = Router();

paymentRouter.use(requireAuth);

paymentRouter.post(
  '/intents',
  requireRole(['patient']),
  validateRequest({ body: createPaymentIntentSchema }),
  asyncHandler(createPaymentIntentHandler)
);

paymentRouter.post(
  '/intents/:intentId/confirm',
  requireRole(['patient']),
  validateRequest({ params: paymentIntentParamSchema, body: confirmPaymentIntentSchema }),
  asyncHandler(confirmPaymentIntentHandler)
);

paymentRouter.get('/', asyncHandler(listPaymentsHandler));

paymentRouter.get(
  '/:intentId',
  validateRequest({ params: paymentIntentParamSchema }),
  asyncHandler(getPaymentHandler)
);

paymentRouter.get(
  '/:intentId/receipt/pdf',
  validateRequest({ params: paymentIntentParamSchema, query: prescriptionPdfQuerySchema }),
  asyncHandler(downloadPaymentReceiptPdfHandler)
);
