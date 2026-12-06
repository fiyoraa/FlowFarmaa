import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import type { HydratedDocument } from 'mongoose';

export type TemperatureLogDocument = HydratedDocument<TemperatureLog>;

@Schema({
  collection: 'temperature_logs',
  versionKey: false,
})
export class TemperatureLog {
  @Prop({ required: true, type: String })
  refrigeratorId!: string;

  @Prop({ required: true, type: String })
  pharmacyId!: string;

  @Prop({ required: true, type: Number })
  temperatureCelsius!: number;

  @Prop({ required: true, type: Number })
  minSafeCelsius!: number;

  @Prop({ required: true, type: Number })
  maxSafeCelsius!: number;

  @Prop({ required: true, type: Boolean })
  isOutOfRange!: boolean;

  @Prop({ required: true, type: Date })
  recordedAt!: Date;

  @Prop({ required: true, type: Date, default: () => new Date() })
  ingestedAt!: Date;
}

export const TemperatureLogSchema = SchemaFactory.createForClass(TemperatureLog);

TemperatureLogSchema.index({ refrigeratorId: 1, recordedAt: -1 });
TemperatureLogSchema.index({ pharmacyId: 1, recordedAt: -1 });
// Automatic 90-day retention for high-volume sensor telemetry
TemperatureLogSchema.index({ recordedAt: 1 }, { expireAfterSeconds: 7_776_000 });
