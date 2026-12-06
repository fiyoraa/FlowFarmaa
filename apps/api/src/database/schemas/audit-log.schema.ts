import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Schema as MongooseSchema, type HydratedDocument } from 'mongoose';

export type AuditLogDocument = HydratedDocument<AuditLog>;

@Schema({
  collection: 'audit_logs',
  versionKey: false,
})
export class AuditLog {
  @Prop({ required: false, type: String, default: null })
  actorUserId!: string | null;

  @Prop({ required: false, type: String, default: null })
  actorRole!: string | null;

  @Prop({ required: false, type: String, default: null })
  pharmacyId!: string | null;

  @Prop({ required: true, type: String })
  action!: string;

  @Prop({ required: true, type: String })
  entityType!: string;

  @Prop({ required: true, type: String })
  entityId!: string;

  @Prop({ required: false, type: MongooseSchema.Types.Mixed, default: null })
  before!: Record<string, unknown> | null;

  @Prop({ required: false, type: MongooseSchema.Types.Mixed, default: null })
  after!: Record<string, unknown> | null;

  @Prop({ required: false, type: MongooseSchema.Types.Mixed, default: null })
  metadata!: Record<string, unknown> | null;

  @Prop({ required: true, type: Date, default: () => new Date() })
  occurredAt!: Date;
}

export const AuditLogSchema = SchemaFactory.createForClass(AuditLog);

AuditLogSchema.index({ entityType: 1, entityId: 1, occurredAt: -1 });
AuditLogSchema.index({ actorUserId: 1, occurredAt: -1 });
AuditLogSchema.index({ action: 1, occurredAt: -1 });
