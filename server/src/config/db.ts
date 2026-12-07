import mongoose, { type ClientSession } from 'mongoose';
import { env } from './env.js';

let isConnected = false;
let supportsTransactions = false;
let listenersBound = false;

export interface DatabaseHealth {
  connected: boolean;
  readyState: number;
  supportsTransactions: boolean;
  host?: string;
  dbName?: string;
}

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly details?: unknown;

  constructor(message: string, statusCode = 500, code = 'INTERNAL_ERROR', details?: unknown) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    Error.captureStackTrace(this, this.constructor);
  }
}

export function normalizeDatabaseError(err: unknown): AppError {
  if (err instanceof AppError) return err;

  const maybeErr = err as {
    code?: number;
    name?: string;
    message?: string;
    keyPattern?: Record<string, unknown>;
    errors?: Record<string, { message: string }>;
  };

  if (maybeErr?.code === 11000) {
    const keys = maybeErr.keyPattern ? Object.keys(maybeErr.keyPattern) : [];
    const isSlotConflict =
      keys.includes('doctorId') && keys.includes('date') && keys.includes('timeSlot');
    return new AppError(
      isSlotConflict
        ? 'This appointment slot was just reserved by another patient. Please select another time.'
        : 'A record with this unique identifier already exists.',
      409,
      isSlotConflict ? 'SLOT_ALREADY_BOOKED' : 'DUPLICATE_RESOURCE',
      { keys }
    );
  }

  if (maybeErr?.name === 'ValidationError' && maybeErr.errors) {
    const details = Object.entries(maybeErr.errors).map(([field, val]) => ({
      field,
      message: val.message,
    }));
    return new AppError('Validation failed while saving clinical record.', 400, 'VALIDATION_ERROR', details);
  }

  if (maybeErr?.name === 'CastError') {
    return new AppError('Invalid resource identifier format.', 400, 'INVALID_ID');
  }

  return new AppError(
    maybeErr?.message || 'Database operation failed.',
    500,
    'DATABASE_ERROR'
  );
}

function bindConnectionListeners(): void {
  if (listenersBound) return;
  listenersBound = true;

  mongoose.connection.on('error', (err) => {
    console.error('[MongoDB] Connection error intercepted:', err.message);
  });

  mongoose.connection.on('disconnected', () => {
    isConnected = false;
    console.warn('[MongoDB] Disconnected from server.');
  });

  mongoose.connection.on('reconnected', () => {
    isConnected = true;
    console.info('[MongoDB] Reconnected to server.');
  });
}

async function detectTransactionSupport(): Promise<boolean> {
  try {
    const admin = mongoose.connection.db?.admin();
    if (!admin) return false;
    const hello = await admin.command({ hello: 1 });
    return Boolean(hello.setName || hello.msg === 'isdbgrid');
  } catch {
    return false;
  }
}

export async function connectDatabase(uriOverride?: string, maxRetries = 5): Promise<void> {
  const uri = uriOverride || env.MONGODB_URI;
  if (mongoose.connection.readyState === 1 && isConnected) {
    return;
  }

  bindConnectionListeners();

  let attempt = 0;
  let lastError: unknown;

  while (attempt < maxRetries) {
    attempt += 1;
    try {
      await mongoose.connect(uri, {
        maxPoolSize: 25,
        minPoolSize: 2,
        serverSelectionTimeoutMS: 5000,
        socketTimeoutMS: 30000,
      });

      isConnected = true;
      supportsTransactions = await detectTransactionSupport();

      if (env.NODE_ENV !== 'test') {
        console.info(
          `[MongoDB] Connected (${mongoose.connection.name}) | Transactions: ${
            supportsTransactions ? 'ReplicaSet ACID Enabled' : 'Standalone Atomic Index + Lock Mode'
          }`
        );
      }
      return;
    } catch (err) {
      lastError = err;
      const delayMs = Math.min(1000 * 2 ** (attempt - 1), 8000);
      console.warn(
        `[MongoDB] Connection attempt ${attempt}/${maxRetries} failed: ${
          err instanceof Error ? err.message : String(err)
        }. Retrying in ${delayMs}ms...`
      );
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }

  throw normalizeDatabaseError(lastError);
}

export async function disconnectDatabase(): Promise<void> {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
  isConnected = false;
  supportsTransactions = false;
}

export function getDatabaseHealth(): DatabaseHealth {
  return {
    connected: mongoose.connection.readyState === 1,
    readyState: mongoose.connection.readyState,
    supportsTransactions,
    host: mongoose.connection.host,
    dbName: mongoose.connection.name,
  };
}

export function setTransactionSupportOverride(enabled: boolean): void {
  supportsTransactions = enabled;
}

export async function runInTransaction<T>(
  operation: (session: ClientSession | null) => Promise<T>
): Promise<T> {
  if (!supportsTransactions) {
    try {
      return await operation(null);
    } catch (err) {
      throw normalizeDatabaseError(err);
    }
  }

  const session = await mongoose.startSession();
  try {
    let result!: T;
    await session.withTransaction(async () => {
      result = await operation(session);
    });
    return result;
  } catch (err) {
    throw normalizeDatabaseError(err);
  } finally {
    await session.endSession();
  }
}
