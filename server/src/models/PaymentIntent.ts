import mongoose, { Schema, type Document, type Model, type Types } from 'mongoose';
import type {
  PaymentGatewayEvent,
  PaymentIntentStatus,
  PaymentMethodSummary,
  PaymentMethodType,
} from '../types/contracts.js';

export interface IPaymentIntent extends Document {
  intentId: string;
  clientSecret: string;
  idempotencyKey?: string;
  patientId: Types.ObjectId;
  doctorId: Types.ObjectId;
  appointmentId?: Types.ObjectId;
  amount: number;
  currency: string;
  status: PaymentIntentStatus;
  paymentMethodType?: PaymentMethodType;
  paymentMethodDetails?: PaymentMethodSummary;
  transactionReference?: string;
  receiptNumber?: string;
  failureReason?: string;
  paidAt?: Date;
  refundedAt?: Date;
  refundAmount?: number;
  refundReference?: string;
  webhookEvents: PaymentGatewayEvent[];
  createdAt: Date;
  updatedAt: Date;
}

const gatewayEventSchema = new Schema<PaymentGatewayEvent>(
  {
    eventId: { type: String, required: true },
    type: {
      type: String,
      enum: [
        'payment_intent.created',
        'payment_intent.processing',
        'payment_intent.succeeded',
        'payment_intent.failed',
        'charge.refunded',
      ],
      required: true,
    },
    signature: { type: String, required: true },
    createdAt: { type: String, required: true },
  },
  { _id: false }
);

const paymentIntentSchema = new Schema<IPaymentIntent>(
  {
    intentId: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    clientSecret: {
      type: String,
      required: true,
      unique: true,
    },
    idempotencyKey: {
      type: String,
      sparse: true,
      unique: true,
    },
    patientId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    doctorId: {
      type: Schema.Types.ObjectId,
      ref: 'DoctorProfile',
      required: true,
      index: true,
    },
    appointmentId: {
      type: Schema.Types.ObjectId,
      ref: 'Appointment',
      index: true,
    },
    amount: {
      type: Number,
      required: true,
      min: 0,
    },
    currency: {
      type: String,
      default: 'INR',
      uppercase: true,
      maxlength: 3,
    },
    status: {
      type: String,
      enum: ['requires_payment_method', 'processing', 'succeeded', 'failed', 'refunded'],
      default: 'requires_payment_method',
      required: true,
      index: true,
    },
    paymentMethodType: {
      type: String,
      enum: ['upi_qr', 'upi_id', 'card', 'netbanking', 'wallet'],
    },
    paymentMethodDetails: {
      type: Schema.Types.Mixed,
    },
    transactionReference: {
      type: String,
      sparse: true,
      unique: true,
    },
    receiptNumber: {
      type: String,
      sparse: true,
      unique: true,
    },
    failureReason: {
      type: String,
      maxlength: 400,
    },
    paidAt: {
      type: Date,
    },
    refundedAt: {
      type: Date,
    },
    refundAmount: {
      type: Number,
      min: 0,
    },
    refundReference: {
      type: String,
    },
    webhookEvents: {
      type: [gatewayEventSchema],
      default: [],
    },
  },
  { timestamps: true }
);

paymentIntentSchema.index({ patientId: 1, createdAt: -1 });
paymentIntentSchema.index({ doctorId: 1, status: 1, createdAt: -1 });

export const PaymentIntent: Model<IPaymentIntent> = mongoose.model<IPaymentIntent>(
  'PaymentIntent',
  paymentIntentSchema
);
