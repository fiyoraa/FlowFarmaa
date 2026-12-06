import { PrismaClient } from '@prisma/client';
import mongoose from 'mongoose';
import { AuditLogSchema } from '../src/database/schemas/audit-log.schema';
import { ExcursionEventSchema } from '../src/database/schemas/excursion-event.schema';
import { TemperatureLogSchema } from '../src/database/schemas/temperature-log.schema';
import { buildSeedDataset } from './seed-data';

async function main(): Promise<void> {
  const prisma = new PrismaClient();
  const dataset = buildSeedDataset();

  console.log('Seeding FlowFarmaa PostgreSQL database...');

  await prisma.$transaction(
    async (tx) => {
      // Clear tables in reverse FK dependency order so the seed script is idempotent
      await tx.notification.deleteMany();
      await tx.pickupBooking.deleteMany();
      await tx.pickupSlot.deleteMany();
      await tx.pickupCounter.deleteMany();
      await tx.stockLedger.deleteMany();
      await tx.reservation.deleteMany();
      await tx.prescriptionStatusHistory.deleteMany();
      await tx.prescriptionItem.deleteMany();
      await tx.prescription.deleteMany();
      await tx.batch.deleteMany();
      await tx.refrigerator.deleteMany();
      await tx.storageLocation.deleteMany();
      await tx.drugInteraction.deleteMany();
      await tx.patientAllergy.deleteMany();
      await tx.drug.deleteMany();
      await tx.patient.deleteMany();
      await tx.refreshToken.deleteMany();
      await tx.user.deleteMany();
      await tx.pharmacy.deleteMany();

      await tx.pharmacy.createMany({ data: dataset.pharmacies });
      await tx.user.createMany({ data: dataset.users });
      await tx.patient.createMany({ data: dataset.patients });
      await tx.drug.createMany({ data: dataset.drugs });
      await tx.patientAllergy.createMany({ data: dataset.patientAllergies });
      await tx.drugInteraction.createMany({ data: dataset.drugInteractions });
      await tx.storageLocation.createMany({ data: dataset.storageLocations });
      await tx.refrigerator.createMany({ data: dataset.refrigerators });
      await tx.batch.createMany({ data: dataset.batches });
      await tx.stockLedger.createMany({ data: dataset.stockLedgers });
      await tx.pickupCounter.createMany({ data: dataset.pickupCounters });
      await tx.pickupSlot.createMany({ data: dataset.pickupSlots });
    },
    { timeout: 30_000 },
  );

  await prisma.$disconnect();

  console.log(
    `PostgreSQL seeded: ${dataset.pharmacies.length} pharmacies, ${dataset.users.length} users, ${dataset.patients.length} patients, ${dataset.drugs.length} drugs, ${dataset.batches.length} batches, ${dataset.refrigerators.length} refrigerators, ${dataset.pickupSlots.length} pickup slots.`,
  );

  const mongoUri = process.env.MONGODB_URI;
  if (mongoUri) {
    console.log('Seeding FlowFarmaa MongoDB collections...');
    await mongoose.connect(mongoUri, { serverSelectionTimeoutMS: 5000 });
    try {
      const TemperatureLogModel =
        mongoose.models.TemperatureLog ?? mongoose.model('TemperatureLog', TemperatureLogSchema);
      const ExcursionEventModel =
        mongoose.models.ExcursionEvent ?? mongoose.model('ExcursionEvent', ExcursionEventSchema);
      const AuditLogModel = mongoose.models.AuditLog ?? mongoose.model('AuditLog', AuditLogSchema);

      await Promise.all([
        TemperatureLogModel.deleteMany({}),
        ExcursionEventModel.deleteMany({}),
        AuditLogModel.deleteMany({}),
      ]);

      const now = Date.now();
      const baselineReadings = dataset.refrigerators.flatMap((fridge, index) => [
        {
          refrigeratorId: fridge.id,
          pharmacyId: fridge.pharmacyId,
          temperatureCelsius: 4.2 + index * 0.2,
          minSafeCelsius: Number(fridge.minTempCelsius),
          maxSafeCelsius: Number(fridge.maxTempCelsius),
          isOutOfRange: false,
          recordedAt: new Date(now - 10 * 60_000),
          ingestedAt: new Date(),
        },
        {
          refrigeratorId: fridge.id,
          pharmacyId: fridge.pharmacyId,
          temperatureCelsius: 4.5 + index * 0.2,
          minSafeCelsius: Number(fridge.minTempCelsius),
          maxSafeCelsius: Number(fridge.maxTempCelsius),
          isOutOfRange: false,
          recordedAt: new Date(now - 5 * 60_000),
          ingestedAt: new Date(),
        },
      ]);

      await TemperatureLogModel.insertMany(baselineReadings);
      await AuditLogModel.create({
        actorUserId: dataset.users[0]?.id ?? null,
        actorRole: 'SYSTEM',
        pharmacyId: null,
        action: 'SEED_COMPLETED',
        entityType: 'System',
        entityId: 'flowfarmaa-seed',
        before: null,
        after: {
          pharmacies: dataset.pharmacies.length,
          drugs: dataset.drugs.length,
          batches: dataset.batches.length,
          refrigerators: dataset.refrigerators.length,
        },
        metadata: { source: 'prisma/seed.ts' },
        occurredAt: new Date(),
      });

      console.log(`MongoDB seeded: ${baselineReadings.length} baseline temperature readings.`);
    } finally {
      await mongoose.disconnect();
    }
  } else {
    console.log('MONGODB_URI not set; skipping MongoDB baseline seed.');
  }
}

main().catch((error: unknown) => {
  console.error('Seed failed:', error);
  process.exit(1);
});
