import crypto from 'node:crypto';
import type { Response } from 'express';
import mongoose, { type ClientSession } from 'mongoose';
import PDFDocument from 'pdfkit';
import { AppError, runInTransaction } from '../config/db.js';
import { env } from '../config/env.js';
import {
  DoctorProfile,
  PaymentIntent,
  User,
  type IPaymentIntent,
} from '../models/index.js';
import type {
  AuthenticatedActor,
  PaymentGatewayEvent,
  PaymentIntentDTO,
  PaymentMethodSummary,
  PaymentMethodType,
} from '../types/contracts.js';
import { recordAuditLog } from './audit.service.js';

export const PLATFORM_FEE_RATE = 0.12;

export function calculatePlatformFeeBreakdown(grossAmount: number): {
  platformFeeRate: number;
  platformFeeAmount: number;
  doctorNetAmount: number;
} {
  const safeGross = Math.max(0, Math.round(grossAmount));
  const platformFeeAmount = Math.round(safeGross * PLATFORM_FEE_RATE);
  return {
    platformFeeRate: PLATFORM_FEE_RATE,
    platformFeeAmount,
    doctorNetAmount: Math.max(0, safeGross - platformFeeAmount),
  };
}

const BANK_NAMES: Record<string, string> = {
  HDFC: 'HDFC Bank NetBanking',
  ICICI: 'ICICI Bank Internet Banking',
  SBI: 'State Bank of India (SBI)',
  AXIS: 'Axis Bank NetBanking',
  KOTAK: 'Kotak Mahindra Bank',
  YES: 'Yes Bank NetBanking',
};

const WALLET_PROVIDERS = new Set([
  'PhonePe Wallet',
  'Amazon Pay',
  'Paytm Wallet',
  'PulsePay Credits',
]);

function signGatewayEvent(payload: Record<string, unknown>): string {
  return crypto
    .createHmac('sha256', env.JWT_ACCESS_SECRET)
    .update(JSON.stringify(payload))
    .digest('hex');
}

function buildGatewayEvent(type: PaymentGatewayEvent['type'], intentId: string): PaymentGatewayEvent {
  const eventId = `pp_evt_${crypto.randomBytes(6).toString('hex')}`;
  const createdAt = new Date().toISOString();
  const signature = signGatewayEvent({ eventId, type, intentId, createdAt });
  return { eventId, type, signature, createdAt };
}

export function validateLuhn(cardNumberDigits: string): boolean {
  if (!/^\d{13,19}$/.test(cardNumberDigits)) return false;
  let sum = 0;
  let shouldDouble = false;
  for (let i = cardNumberDigits.length - 1; i >= 0; i -= 1) {
    let digit = Number(cardNumberDigits[i]);
    if (shouldDouble) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
    shouldDouble = !shouldDouble;
  }
  return sum % 10 === 0;
}

export function detectCardBrand(digits: string): string {
  if (/^4/.test(digits)) return 'Visa';
  if (/^(5[1-5]|2[2-7])/.test(digits)) return 'Mastercard';
  if (/^(60|65|81|82|508)/.test(digits)) return 'RuPay';
  if (/^3[47]/.test(digits)) return 'Amex';
  return 'Card';
}

type HydratablePaymentIntent = Pick<
  IPaymentIntent,
  | 'intentId'
  | 'clientSecret'
  | 'patientId'
  | 'doctorId'
  | 'appointmentId'
  | 'amount'
  | 'currency'
  | 'status'
  | 'paymentMethodType'
  | 'paymentMethodDetails'
  | 'transactionReference'
  | 'receiptNumber'
  | 'failureReason'
  | 'paidAt'
  | 'refundedAt'
  | 'refundAmount'
  | 'refundReference'
  | 'webhookEvents'
  | 'createdAt'
  | 'updatedAt'
> & { _id: mongoose.Types.ObjectId };

async function hydratePaymentIntents(
  docs: ReadonlyArray<HydratablePaymentIntent>
): Promise<PaymentIntentDTO[]> {
  if (docs.length === 0) return [];

  const patientIds = [...new Set(docs.map((d) => d.patientId.toString()))];
  const doctorIds = [...new Set(docs.map((d) => d.doctorId.toString()))];

  const [patients, doctors] = await Promise.all([
    User.find({ _id: { $in: patientIds } })
      .select('firstName lastName')
      .lean(),
    DoctorProfile.find({ _id: { $in: doctorIds } })
      .select('userId specialty')
      .lean(),
  ]);

  const docUserIds = [...new Set(doctors.map((d) => d.userId.toString()))];
  const docUsers = await User.find({ _id: { $in: docUserIds } })
    .select('firstName lastName')
    .lean();

  const patientMap = new Map(patients.map((u) => [u._id.toString(), u]));
  const doctorMap = new Map(doctors.map((d) => [d._id.toString(), d]));
  const docUserMap = new Map(docUsers.map((u) => [u._id.toString(), u]));

  return docs.map((pi) => {
    const p = patientMap.get(pi.patientId.toString());
    const d = doctorMap.get(pi.doctorId.toString());
    const du = d ? docUserMap.get(d.userId.toString()) : undefined;
    const feeBreakdown = calculatePlatformFeeBreakdown(pi.amount);

    return {
      id: pi._id.toString(),
      intentId: pi.intentId,
      clientSecret: pi.clientSecret,
      patientId: pi.patientId.toString(),
      doctorId: pi.doctorId.toString(),
      appointmentId: pi.appointmentId?.toString(),
      patientName: p ? `${p.firstName} ${p.lastName}`.trim() : undefined,
      doctorName: du ? `Dr. ${du.firstName} ${du.lastName}`.trim() : undefined,
      doctorSpecialty: d?.specialty,
      amount: pi.amount,
      currency: pi.currency,
      status: pi.status,
      paymentMethodType: pi.paymentMethodType,
      paymentMethodDetails: pi.paymentMethodDetails,
      transactionReference: pi.transactionReference,
      receiptNumber: pi.receiptNumber,
      failureReason: pi.failureReason,
      paidAt: pi.paidAt?.toISOString(),
      refundedAt: pi.refundedAt?.toISOString(),
      refundAmount: pi.refundAmount,
      refundReference: pi.refundReference,
      ...feeBreakdown,
      receiptPdfUrl: `/api/payments/${pi.intentId}/receipt/pdf`,
      webhookEvents: pi.webhookEvents ?? [],
      createdAt: pi.createdAt.toISOString(),
      updatedAt: pi.updatedAt.toISOString(),
    };
  });
}

export interface CreatePaymentIntentInput {
  patientId: string;
  doctorId: string;
  idempotencyKey?: string;
  ipAddress?: string;
}

export async function createPaymentIntent(
  input: CreatePaymentIntentInput
): Promise<PaymentIntentDTO> {
  if (!mongoose.isValidObjectId(input.doctorId)) {
    throw new AppError('Invalid doctor ID.', 400, 'INVALID_ID');
  }

  if (input.idempotencyKey) {
    const existing = await PaymentIntent.findOne({
      idempotencyKey: input.idempotencyKey,
      patientId: input.patientId,
    });
    if (existing) {
      const [dto] = await hydratePaymentIntents([existing]);
      return dto;
    }
  }

  const doctor = await DoctorProfile.findById(input.doctorId).lean();
  if (!doctor) {
    throw new AppError('Doctor profile not found.', 404, 'DOCTOR_NOT_FOUND');
  }
  if (doctor.verificationStatus !== 'verified') {
    throw new AppError('Doctor is not verified to accept payments.', 400, 'DOCTOR_NOT_VERIFIED');
  }

  const intentId = `pp_pi_${crypto.randomBytes(10).toString('hex')}`;
  const clientSecret = `pp_secret_${crypto.randomBytes(16).toString('hex')}`;
  const qrReference = `PQR${crypto.randomBytes(5).toString('hex').toUpperCase()}`;
  const upiHandle = 'pulsehealth@pulsepay';
  const amount = Math.max(0, Math.round(doctor.consultationFee));
  const currency = doctor.currency || 'INR';

  const qrPayload = `upi://pay?pa=${encodeURIComponent(upiHandle)}&pn=${encodeURIComponent(
    'PulseHealth Care'
  )}&tr=${qrReference}&tn=${encodeURIComponent(`Consultation ${doctor.specialty}`)}&am=${amount.toFixed(
    2
  )}&cu=${currency}`;

  const created = await PaymentIntent.create({
    intentId,
    clientSecret,
    idempotencyKey: input.idempotencyKey,
    patientId: input.patientId,
    doctorId: doctor._id,
    amount,
    currency,
    status: 'requires_payment_method',
    paymentMethodDetails: {
      qrPayload,
      qrReference,
      upiHandle,
    },
    webhookEvents: [buildGatewayEvent('payment_intent.created', intentId)],
  });

  await recordAuditLog({
    actorId: input.patientId,
    actorRole: 'patient',
    action: 'payment.intent_created',
    resourceType: 'PaymentIntent',
    resourceId: created.intentId,
    ipAddress: input.ipAddress,
    metadata: { amount, currency, doctorId: doctor._id.toString() },
  });

  const [dto] = await hydratePaymentIntents([created]);
  return dto;
}

export interface ConfirmPaymentInput {
  intentId: string;
  actor: AuthenticatedActor;
  clientSecret: string;
  paymentMethodType: PaymentMethodType;
  upiId?: string;
  card?: {
    cardNumber: string;
    expMonth: string;
    expYear: string;
    cvv: string;
    cardholderName: string;
  };
  netbanking?: {
    bankCode: string;
  };
  wallet?: {
    walletProvider: string;
  };
  simulateOutcome?: 'succeed' | 'fail';
  ipAddress?: string;
}

export async function confirmPaymentIntent(input: ConfirmPaymentInput): Promise<PaymentIntentDTO> {
  const intent = await PaymentIntent.findOne({ intentId: input.intentId });
  if (!intent) {
    throw new AppError('Payment intent not found.', 404, 'PAYMENT_INTENT_NOT_FOUND');
  }

  if (intent.patientId.toString() !== input.actor.userId && input.actor.role !== 'admin') {
    throw new AppError('You are not authorized to pay this intent.', 403, 'FORBIDDEN');
  }

  if (intent.clientSecret !== input.clientSecret) {
    throw new AppError('Invalid payment client secret.', 403, 'INVALID_CLIENT_SECRET');
  }

  if (intent.status === 'succeeded') {
    const [dto] = await hydratePaymentIntents([intent]);
    return dto;
  }

  if (intent.status === 'refunded') {
    throw new AppError('This payment intent has already been refunded.', 409, 'PAYMENT_REFUNDED');
  }

  const methodSummary: PaymentMethodSummary = { ...(intent.paymentMethodDetails ?? {}) };
  let declineReason: string | undefined;

  if (input.paymentMethodType === 'upi_id') {
    const vpa = input.upiId?.trim().toLowerCase() ?? '';
    if (!/^[a-z0-9._-]{2,}@[a-z]{2,}$/.test(vpa)) {
      throw new AppError(
        'Enter a valid UPI ID (for example, name@okicici or user@ybl).',
        400,
        'INVALID_UPI_ID'
      );
    }
    methodSummary.vpa = vpa;
    if (vpa.startsWith('fail@') || vpa.startsWith('decline@')) {
      declineReason = 'UPI collect request declined or timed out by issuer bank.';
    }
  } else if (input.paymentMethodType === 'upi_qr') {
    if (!methodSummary.qrReference) {
      methodSummary.qrReference = `PQR${crypto.randomBytes(5).toString('hex').toUpperCase()}`;
    }
    methodSummary.upiHandle = methodSummary.upiHandle || 'pulsehealth@pulsepay';
  } else if (input.paymentMethodType === 'card') {
    if (!input.card) {
      throw new AppError('Card details are required.', 400, 'CARD_DETAILS_REQUIRED');
    }
    const digits = input.card.cardNumber.replace(/[\s-]/g, '');
    if (!validateLuhn(digits)) {
      throw new AppError('Card number failed Luhn checksum validation.', 400, 'INVALID_CARD_NUMBER');
    }

    const expMonth = Number(input.card.expMonth);
    const expYearRaw = Number(input.card.expYear);
    const fullExpYear = expYearRaw < 100 ? 2000 + expYearRaw : expYearRaw;
    const now = new Date();
    const isExpired =
      expMonth < 1 ||
      expMonth > 12 ||
      fullExpYear < now.getFullYear() ||
      (fullExpYear === now.getFullYear() && expMonth < now.getMonth() + 1);
    if (isExpired) {
      throw new AppError('Card expiry date has passed.', 400, 'CARD_EXPIRED');
    }

    if (!/^\d{3,4}$/.test(input.card.cvv.trim())) {
      throw new AppError('Invalid CVV/CVC security code.', 400, 'INVALID_CVV');
    }

    const brand = detectCardBrand(digits);
    methodSummary.brand = brand;
    methodSummary.last4 = digits.slice(-4);
    methodSummary.expMonth = String(expMonth).padStart(2, '0');
    methodSummary.expYear = String(fullExpYear);
    methodSummary.cardholderName = input.card.cardholderName.trim();

    // Standard Stripe-style test decline BIN ending in 0002 or 0341
    if (digits.endsWith('0002') || digits.endsWith('0341')) {
      declineReason = 'Your card was declined by the issuing bank (insufficient funds / test decline).';
    }
  } else if (input.paymentMethodType === 'netbanking') {
    const code = input.netbanking?.bankCode?.trim().toUpperCase() ?? '';
    if (!BANK_NAMES[code]) {
      throw new AppError('Please select a supported NetBanking bank.', 400, 'INVALID_BANK_CODE');
    }
    methodSummary.bankCode = code;
    methodSummary.bankName = BANK_NAMES[code];
  } else if (input.paymentMethodType === 'wallet') {
    const provider = input.wallet?.walletProvider?.trim() ?? '';
    if (!WALLET_PROVIDERS.has(provider)) {
      throw new AppError('Please select a supported wallet provider.', 400, 'INVALID_WALLET');
    }
    methodSummary.walletProvider = provider;
  }

  if (input.simulateOutcome === 'fail' && !declineReason) {
    declineReason = 'Payment authorization declined by simulated gateway rule.';
  }

  intent.paymentMethodType = input.paymentMethodType;
  intent.paymentMethodDetails = methodSummary;
  intent.webhookEvents.push(buildGatewayEvent('payment_intent.processing', intent.intentId));

  if (declineReason) {
    intent.status = 'failed';
    intent.failureReason = declineReason;
    intent.webhookEvents.push(buildGatewayEvent('payment_intent.failed', intent.intentId));
    await intent.save();

    await recordAuditLog({
      actorId: input.actor.userId,
      actorRole: input.actor.role,
      actorEmail: input.actor.email,
      action: 'payment.failed',
      resourceType: 'PaymentIntent',
      resourceId: intent.intentId,
      outcome: 'failure',
      ipAddress: input.ipAddress,
      metadata: {
        paymentMethodType: input.paymentMethodType,
        reason: declineReason,
      },
    });

    throw new AppError(declineReason, 402, 'PAYMENT_DECLINED', {
      intentId: intent.intentId,
      status: 'failed',
    });
  }

  const paidAt = new Date();
  const compactDate = paidAt.toISOString().slice(0, 10).replace(/-/g, '');
  intent.status = 'succeeded';
  intent.failureReason = undefined;
  intent.paidAt = paidAt;
  intent.transactionReference = `PP-TXN-${compactDate}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
  intent.receiptNumber = `PP-RCPT-${compactDate}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
  intent.webhookEvents.push(buildGatewayEvent('payment_intent.succeeded', intent.intentId));

  await intent.save();

  await recordAuditLog({
    actorId: input.actor.userId,
    actorRole: input.actor.role,
    actorEmail: input.actor.email,
    action: 'payment.succeeded',
    resourceType: 'PaymentIntent',
    resourceId: intent.intentId,
    ipAddress: input.ipAddress,
    metadata: {
      amount: intent.amount,
      currency: intent.currency,
      paymentMethodType: intent.paymentMethodType,
      transactionReference: intent.transactionReference,
    },
  });

  const [dto] = await hydratePaymentIntents([intent]);
  return dto;
}

export async function refundPaymentIntentForAppointment(
  paymentIntentId: string,
  actor: AuthenticatedActor,
  reason: string,
  session?: ClientSession | null
): Promise<IPaymentIntent | null> {
  const intent = await PaymentIntent.findOne({ intentId: paymentIntentId }).session(session ?? null);
  if (!intent || intent.status !== 'succeeded') return null;

  intent.status = 'refunded';
  intent.refundedAt = new Date();
  intent.refundAmount = intent.amount;
  intent.refundReference = `PP-RFND-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
  intent.webhookEvents.push(buildGatewayEvent('charge.refunded', intent.intentId));
  await intent.save(session ? { session } : undefined);

  await recordAuditLog({
    actorId: actor.userId,
    actorRole: actor.role,
    actorEmail: actor.email,
    action: 'payment.refunded',
    resourceType: 'PaymentIntent',
    resourceId: intent.intentId,
    metadata: {
      refundAmount: intent.refundAmount,
      refundReference: intent.refundReference,
      reason,
    },
    session,
  });

  return intent;
}

export async function listPaymentIntentsForActor(
  actor: AuthenticatedActor
): Promise<PaymentIntentDTO[]> {
  const query: Record<string, unknown> = {};
  if (actor.role === 'patient') {
    query.patientId = actor.userId;
  } else if (actor.role === 'doctor') {
    const dp = actor.doctorProfileId
      ? { _id: actor.doctorProfileId }
      : await DoctorProfile.findOne({ userId: actor.userId }).select('_id').lean();
    if (!dp) return [];
    query.doctorId = dp._id;
  }

  const docs = await PaymentIntent.find(query).sort({ createdAt: -1 }).limit(150).lean();
  return hydratePaymentIntents(docs);
}

export async function getPaymentIntentForActor(
  intentId: string,
  actor: AuthenticatedActor
): Promise<PaymentIntentDTO> {
  const intent = await PaymentIntent.findOne({ intentId });
  if (!intent) {
    throw new AppError('Payment intent not found.', 404, 'PAYMENT_INTENT_NOT_FOUND');
  }

  let doctorProfileId = actor.doctorProfileId;
  if (actor.role === 'doctor' && !doctorProfileId) {
    const dp = await DoctorProfile.findOne({ userId: actor.userId }).select('_id').lean();
    doctorProfileId = dp?._id.toString();
  }

  const allowed =
    actor.role === 'admin' ||
    (actor.role === 'patient' && intent.patientId.toString() === actor.userId) ||
    (actor.role === 'doctor' && doctorProfileId && intent.doctorId.toString() === doctorProfileId);

  if (!allowed) {
    throw new AppError('Access denied for this payment receipt.', 403, 'FORBIDDEN');
  }

  const [dto] = await hydratePaymentIntents([intent]);
  return dto;
}

function formatPaymentMethodLabel(pi: PaymentIntentDTO): string {
  const d = pi.paymentMethodDetails;
  switch (pi.paymentMethodType) {
    case 'upi_qr':
      return `UPI QR Scan (${d?.qrReference ?? 'Instant NPCI'})`;
    case 'upi_id':
      return `UPI ID (${d?.vpa ?? 'Verified VPA'})`;
    case 'card':
      return `${d?.brand ?? 'Card'} ending in ${d?.last4 ?? '****'}`;
    case 'netbanking':
      return d?.bankName ?? `NetBanking (${d?.bankCode ?? 'Bank'})`;
    case 'wallet':
      return d?.walletProvider ?? 'Digital Wallet';
    default:
      return 'PulsePay Gateway';
  }
}

export async function streamPaymentReceiptPdfToResponse(
  intentId: string,
  actor: AuthenticatedActor,
  res: Response,
  options?: { inline?: boolean }
): Promise<void> {
  const pi = await getPaymentIntentForActor(intentId, actor);
  if (pi.status !== 'succeeded' && pi.status !== 'refunded') {
    throw new AppError('Receipt PDF is available only for settled payments.', 409, 'PAYMENT_NOT_SETTLED');
  }

  const fileName = `${pi.receiptNumber || pi.intentId}.pdf`;
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader(
    'Content-Disposition',
    `${options?.inline ? 'inline' : 'attachment'}; filename="${fileName}"`
  );
  res.setHeader('Cache-Control', 'no-store');

  const doc = new PDFDocument({
    size: 'A4',
    margin: 48,
    info: {
      Title: `PulsePay Receipt ${pi.receiptNumber || pi.intentId}`,
      Author: 'PulseHealth Care Platform — PulsePay Gateway',
    },
  });

  doc.pipe(res);

  const teal = '#0F766E';
  const darkSlate = '#0C1726';
  const muted = '#475569';
  const border = '#CBD5E1';
  const left = 48;
  const pageWidth = doc.page.width - 96;

  doc.rect(0, 0, doc.page.width, 90).fill(darkSlate);
  doc
    .fillColor('#FFFFFF')
    .font('Helvetica-Bold')
    .fontSize(20)
    .text('PULSEPAY PAYMENT RECEIPT', left, 24);
  doc
    .font('Helvetica')
    .fontSize(9.5)
    .fillColor('#5EEAD4')
    .text('PulseHealth Care Platform · Self-Hosted INR Gateway Invoice', left, 50);

  doc
    .font('Helvetica-Bold')
    .fontSize(11)
    .fillColor('#FFFFFF')
    .text(pi.receiptNumber || pi.intentId, left, 26, { width: pageWidth, align: 'right' });
  doc
    .font('Helvetica')
    .fontSize(9)
    .fillColor('#CBD5E1')
    .text(`Status: ${pi.status.toUpperCase()}`, left, 46, { width: pageWidth, align: 'right' });

  let y = 114;
  doc.roundedRect(left, y, pageWidth, 118, 6).fillAndStroke('#F8FAFC', border);

  doc.fillColor(teal).font('Helvetica-Bold').fontSize(9).text('PAYMENT SUMMARY', left + 14, y + 12);
  doc
    .fillColor(darkSlate)
    .font('Helvetica-Bold')
    .fontSize(18)
    .text(`INR ${pi.amount.toLocaleString('en-IN')}.00`, left + 14, y + 28);
  doc
    .fillColor(muted)
    .font('Helvetica')
    .fontSize(9)
    .text(`Patient: ${pi.patientName || pi.patientId}`, left + 14, y + 56)
    .text(
      `Physician: ${pi.doctorName || 'Clinician'} (${pi.doctorSpecialty || 'Consultation'})`,
      left + 14,
      y + 72
    )
    .text(`Method: ${formatPaymentMethodLabel(pi)}`, left + 14, y + 88);

  const rightX = left + pageWidth / 2 + 12;
  doc
    .fillColor(muted)
    .font('Helvetica')
    .fontSize(9)
    .text(`Intent ID: ${pi.intentId}`, rightX, y + 32)
    .text(`Txn Ref: ${pi.transactionReference || 'N/A'}`, rightX, y + 48)
    .text(`Paid At: ${pi.paidAt ? new Date(pi.paidAt).toUTCString() : 'N/A'}`, rightX, y + 64);

  if (pi.status === 'refunded' && pi.refundReference) {
    doc
      .fillColor('#DC2626')
      .font('Helvetica-Bold')
      .text(
        `Refunded: INR ${(pi.refundAmount ?? pi.amount).toLocaleString('en-IN')}.00 (${pi.refundReference})`,
        rightX,
        y + 84
      );
  }

  y += 140;
  doc.rect(left, y, pageWidth, 24).fill(teal);
  doc.fillColor('#FFFFFF').font('Helvetica-Bold').fontSize(9);
  doc.text('DESCRIPTION', left + 10, y + 7);
  doc.text('AMOUNT (INR)', left + 10, y + 7, { width: pageWidth - 20, align: 'right' });
  y += 24;

  doc.rect(left, y, pageWidth, 34).fillAndStroke('#FFFFFF', border);
  doc
    .fillColor(darkSlate)
    .font('Helvetica')
    .fontSize(9.5)
    .text(`Clinical Consultation — ${pi.doctorName || 'Specialist'}`, left + 10, y + 11);
  doc
    .font('Helvetica-Bold')
    .text(`INR ${pi.amount.toLocaleString('en-IN')}.00`, left + 10, y + 11, {
      width: pageWidth - 20,
      align: 'right',
    });
  y += 34;

  doc.rect(left, y, pageWidth, 30).fillAndStroke('#F8FAFC', border);
  doc
    .fillColor(muted)
    .font('Helvetica')
    .fontSize(9)
    .text('PulsePay Gateway Convenience Fee', left + 10, y + 9);
  doc
    .font('Helvetica')
    .text('INR 0.00', left + 10, y + 9, { width: pageWidth - 20, align: 'right' });
  y += 48;

  const latestEvt = pi.webhookEvents[pi.webhookEvents.length - 1];
  doc.roundedRect(left, y, pageWidth, 62, 6).fillAndStroke('#F1F5F9', border);
  doc
    .fillColor(darkSlate)
    .font('Helvetica-Bold')
    .fontSize(8.5)
    .text('PULSEPAY GATEWAY CRYPTOGRAPHIC SIGNATURE', left + 12, y + 12);
  doc
    .fillColor(teal)
    .font('Courier')
    .fontSize(7.5)
    .text(
      `Event: ${latestEvt?.type ?? 'payment_intent.succeeded'} | HMAC-SHA256: ${
        latestEvt?.signature ?? 'verified'
      }`,
      left + 12,
      y + 30,
      { width: pageWidth - 24 }
    );

  doc.end();
}

export async function linkPaymentIntentToAppointment(
  intentId: string,
  patientId: string,
  doctorId: string,
  appointmentId: mongoose.Types.ObjectId,
  session: ClientSession | null
): Promise<IPaymentIntent> {
  const intent = await PaymentIntent.findOne({ intentId }).session(session ?? null);
  if (!intent) {
    throw new AppError('Payment intent not found.', 404, 'PAYMENT_INTENT_NOT_FOUND');
  }
  if (intent.patientId.toString() !== patientId || intent.doctorId.toString() !== doctorId) {
    throw new AppError('Payment intent does not match this patient/doctor booking.', 403, 'PAYMENT_MISMATCH');
  }
  if (intent.status !== 'succeeded') {
    throw new AppError(
      'Payment must be completed before finalizing the appointment.',
      402,
      'PAYMENT_REQUIRED'
    );
  }
  if (intent.appointmentId && intent.appointmentId.toString() !== appointmentId.toString()) {
    throw new AppError(
      'This payment transaction is already linked to another appointment.',
      409,
      'PAYMENT_ALREADY_USED'
    );
  }

  intent.appointmentId = appointmentId;
  await intent.save(session ? { session } : undefined);
  return intent;
}

export async function runPaymentTransaction<T>(op: (session: ClientSession | null) => Promise<T>): Promise<T> {
  return runInTransaction(op);
}
