import type { Response } from 'express';
import { AppError } from '../config/db.js';
import {
  getPrescriptionForActor,
  issuePrescription,
  listPrescriptionsForActor,
} from '../services/ehr.service.js';
import { streamPrescriptionPdfToResponse } from '../services/pdf.service.js';
import type { AuthenticatedRequest } from '../types/contracts.js';
import { getParam, sendSuccess } from '../utils/http.js';
import type { CreatePrescriptionBody } from '../validators/schemas.js';

export async function createPrescription(req: AuthenticatedRequest, res: Response): Promise<void> {
  if (!req.auth) {
    throw new AppError('Authentication required.', 401, 'UNAUTHORIZED');
  }

  const body = req.body as CreatePrescriptionBody;
  const prescription = await issuePrescription({
    appointmentId: body.appointmentId,
    actor: req.auth,
    diagnosis: body.diagnosis,
    icd10Code: body.icd10Code,
    clinicalSummary: body.clinicalSummary,
    vitals: body.vitals,
    medications: body.medications,
    labTestsRecommended: body.labTestsRecommended,
    followUpDate: body.followUpDate,
    allergyAcknowledged: body.allergyAcknowledged,
    ipAddress: req.ip,
  });

  sendSuccess(res, prescription, {
    statusCode: 201,
    message: 'Digital prescription issued and verified.',
  });
}

export async function listPrescriptions(req: AuthenticatedRequest, res: Response): Promise<void> {
  if (!req.auth) {
    throw new AppError('Authentication required.', 401, 'UNAUTHORIZED');
  }

  const patientIdFilter =
    typeof req.query.patientId === 'string' ? req.query.patientId : undefined;
  const prescriptions = await listPrescriptionsForActor(req.auth, patientIdFilter);
  sendSuccess(res, prescriptions);
}

export async function getPrescription(req: AuthenticatedRequest, res: Response): Promise<void> {
  if (!req.auth) {
    throw new AppError('Authentication required.', 401, 'UNAUTHORIZED');
  }

  const prescription = await getPrescriptionForActor(getParam(req, 'id'), req.auth);
  sendSuccess(res, prescription);
}

export async function downloadPrescriptionPdf(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  if (!req.auth) {
    throw new AppError('Authentication required.', 401, 'UNAUTHORIZED');
  }

  const inline = req.query.inline === 'true';
  await streamPrescriptionPdfToResponse(getParam(req, 'id'), req.auth, res, {
    inline,
    ipAddress: req.ip,
  });
}
