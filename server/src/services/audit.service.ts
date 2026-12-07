import type { ClientSession } from 'mongoose';
import { AuditLog } from '../models/AuditLog.js';
import type { AuditLogDTO, UserRole } from '../types/contracts.js';

export interface RecordAuditInput {
  actorId?: string;
  actorRole: UserRole | 'system' | 'anonymous';
  actorEmail?: string;
  action: string;
  resourceType: string;
  resourceId?: string;
  outcome?: 'success' | 'failure' | 'blocked';
  ipAddress?: string;
  metadata?: Record<string, unknown>;
  session?: ClientSession | null;
}

export async function recordAuditLog(input: RecordAuditInput): Promise<void> {
  try {
    await AuditLog.create(
      [
        {
          actorId: input.actorId,
          actorRole: input.actorRole,
          actorEmail: input.actorEmail,
          action: input.action,
          resourceType: input.resourceType,
          resourceId: input.resourceId,
          outcome: input.outcome ?? 'success',
          ipAddress: input.ipAddress,
          metadata: input.metadata,
        },
      ],
      input.session ? { session: input.session } : undefined
    );
  } catch (err) {
    console.warn(
      '[Audit] Failed to persist audit log:',
      err instanceof Error ? err.message : String(err)
    );
  }
}

export function serializeAuditLog(doc: {
  _id: { toString(): string };
  actorId?: { toString(): string };
  actorRole: UserRole | 'system' | 'anonymous';
  actorEmail?: string;
  action: string;
  resourceType: string;
  resourceId?: string;
  outcome: 'success' | 'failure' | 'blocked';
  ipAddress?: string;
  metadata?: Record<string, unknown>;
  createdAt: Date;
}): AuditLogDTO {
  return {
    id: doc._id.toString(),
    actorId: doc.actorId?.toString(),
    actorRole: doc.actorRole,
    actorEmail: doc.actorEmail,
    action: doc.action,
    resourceType: doc.resourceType,
    resourceId: doc.resourceId,
    outcome: doc.outcome,
    ipAddress: doc.ipAddress,
    metadata: doc.metadata,
    createdAt: doc.createdAt.toISOString(),
  };
}
