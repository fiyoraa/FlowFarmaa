import type { ModelDefinition } from '@nestjs/mongoose';
import { AuditLog, AuditLogSchema } from './audit-log.schema';
import { ExcursionEvent, ExcursionEventSchema } from './excursion-event.schema';
import { TemperatureLog, TemperatureLogSchema } from './temperature-log.schema';

export * from './audit-log.schema';
export * from './excursion-event.schema';
export * from './temperature-log.schema';

export const MONGO_MODELS: ModelDefinition[] = [
  { name: TemperatureLog.name, schema: TemperatureLogSchema },
  { name: ExcursionEvent.name, schema: ExcursionEventSchema },
  { name: AuditLog.name, schema: AuditLogSchema },
];
