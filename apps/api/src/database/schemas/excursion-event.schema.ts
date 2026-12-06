import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import type { HydratedDocument } from 'mongoose';

export type ExcursionEventDocument = HydratedDocument<ExcursionEvent>;

@Schema({ _id: false })
export class BatchResolutionRecord {
  @Prop({ required: true, type: String })
  batchId!: string;

  @Prop({ required: true, type: String, enum: ['DISCARD', 'RELEASE'] })
  action!: 'DISCARD' | 'RELEASE';

  @Prop({ required: true, type: String })
  resolvedByUserId!: string;

  @Prop({ required: true, type: String })
  reason!: string;

  @Prop({ required: true, type: Date })
  resolvedAt!: Date;
}

export const BatchResolutionRecordSchema = SchemaFactory.createForClass(BatchResolutionRecord);

@Schema({
  collection: 'excursion_events',
  versionKey: false,
  timestamps: true,
})
export class ExcursionEvent {
  @Prop({ required: true, type: String })
  refrigeratorId!: string;

  @Prop({ required: true, type: String })
  pharmacyId!: string;

  @Prop({ required: true, type: String, enum: ['ACTIVE', 'RESOLVED'], default: 'ACTIVE' })
  status!: 'ACTIVE' | 'RESOLVED';

  @Prop({ required: true, type: Date })
  startedAt!: Date;

  @Prop({ required: true, type: Date })
  detectedAt!: Date;

  @Prop({ required: false, type: Date, default: null })
  resolvedAt!: Date | null;

  @Prop({ required: true, type: Number })
  peakTemperatureCelsius!: number;

  @Prop({ required: true, type: Number })
  minTemperatureCelsius!: number;

  @Prop({ required: true, type: Number })
  thresholdMinCelsius!: number;

  @Prop({ required: true, type: Number })
  thresholdMaxCelsius!: number;

  @Prop({ type: [String], default: [] })
  quarantinedBatchIds!: string[];

  @Prop({ required: true, type: Number, default: 0 })
  reallocatedReservationCount!: number;

  @Prop({ type: [String], default: [] })
  needsAttentionPrescriptionIds!: string[];

  @Prop({ type: [BatchResolutionRecordSchema], default: [] })
  resolutions!: BatchResolutionRecord[];
}

export const ExcursionEventSchema = SchemaFactory.createForClass(ExcursionEvent);

ExcursionEventSchema.index({ refrigeratorId: 1, status: 1 });
ExcursionEventSchema.index(
  { refrigeratorId: 1 },
  { unique: true, partialFilterExpression: { status: 'ACTIVE' } },
);
ExcursionEventSchema.index({ pharmacyId: 1, detectedAt: -1 });
