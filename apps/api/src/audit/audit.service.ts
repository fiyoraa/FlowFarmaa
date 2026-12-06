import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import { AuditLog, type AuditLogDocument } from '../database/schemas/audit-log.schema';

export interface CreateAuditLogInput {
  actorUserId?: string | null;
  actorRole?: string | null;
  pharmacyId?: string | null;
  action: string;
  entityType: string;
  entityId: string;
  before?: Record<string, unknown> | null;
  after?: Record<string, unknown> | null;
  metadata?: Record<string, unknown> | null;
}

const SENSITIVE_KEYS = new Set([
  'password',
  'passwordhash',
  'refreshtoken',
  'accesstoken',
  'tokenhash',
  'replacedbytokenhash',
  'sensorapikeyhash',
  'secret',
]);

function sanitizePayload(value: unknown): unknown {
  if (value === null || value === undefined) {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => sanitizePayload(item));
  }
  if (value instanceof Date) {
    return value;
  }
  if (typeof value === 'object') {
    const clean: Record<string, unknown> = {};
    for (const [key, entryValue] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEYS.has(key.toLowerCase())) {
        clean[key] = '[REDACTED]';
      } else {
        clean[key] = sanitizePayload(entryValue);
      }
    }
    return clean;
  }
  return value;
}

@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  constructor(
    @InjectModel(AuditLog.name)
    private readonly auditLogModel: Model<AuditLogDocument>,
  ) {}

  async log(input: CreateAuditLogInput): Promise<void> {
    try {
      await this.auditLogModel.create({
        actorUserId: input.actorUserId ?? null,
        actorRole: input.actorRole ?? null,
        pharmacyId: input.pharmacyId ?? null,
        action: input.action,
        entityType: input.entityType,
        entityId: input.entityId,
        before: input.before ? (sanitizePayload(input.before) as Record<string, unknown>) : null,
        after: input.after ? (sanitizePayload(input.after) as Record<string, unknown>) : null,
        metadata: input.metadata
          ? (sanitizePayload(input.metadata) as Record<string, unknown>)
          : null,
        occurredAt: new Date(),
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown audit write error';
      this.logger.warn(`Failed to write audit log (${input.action}): ${message}`);
    }
  }
}
