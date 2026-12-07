import type { Response } from 'express';
import { AppError } from '../config/db.js';
import {
  confirmPaymentIntent,
  createPaymentIntent,
  getPaymentIntentForActor,
  listPaymentIntentsForActor,
  streamPaymentReceiptPdfToResponse,
} from '../services/payment.service.js';
import type { AuthenticatedRequest } from '../types/contracts.js';
import { getParam, sendSuccess } from '../utils/http.js';

export async function createPaymentIntentHandler(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  if (!req.auth) {
    throw new AppError('Authentication required.', 401, 'UNAUTHORIZED');
  }

  const { doctorId, idempotencyKey } = req.body as {
    doctorId: string;
    idempotencyKey?: string;
  };

  const intent = await createPaymentIntent({
    patientId: req.auth.userId,
    doctorId,
    idempotencyKey,
    ipAddress: req.ip,
  });

  sendSuccess(res, intent, {
    statusCode: 201,
    message: 'PulsePay payment intent created.',
  });
}

export async function confirmPaymentIntentHandler(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  if (!req.auth) {
    throw new AppError('Authentication required.', 401, 'UNAUTHORIZED');
  }

  const intent = await confirmPaymentIntent({
    intentId: getParam(req, 'intentId'),
    actor: req.auth,
    ...req.body,
    ipAddress: req.ip,
  });

  sendSuccess(res, intent, {
    message: 'Payment authorized and settled via PulsePay.',
  });
}

export async function listPaymentsHandler(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  if (!req.auth) {
    throw new AppError('Authentication required.', 401, 'UNAUTHORIZED');
  }

  const list = await listPaymentIntentsForActor(req.auth);
  sendSuccess(res, list);
}

export async function getPaymentHandler(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  if (!req.auth) {
    throw new AppError('Authentication required.', 401, 'UNAUTHORIZED');
  }

  const intent = await getPaymentIntentForActor(getParam(req, 'intentId'), req.auth);
  sendSuccess(res, intent);
}

export async function downloadPaymentReceiptPdfHandler(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  if (!req.auth) {
    throw new AppError('Authentication required.', 401, 'UNAUTHORIZED');
  }

  const inline = req.query.inline === 'true';
  await streamPaymentReceiptPdfToResponse(getParam(req, 'intentId'), req.auth, res, { inline });
}
