import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module';
import { configureApp } from './app.setup';
import type { EnvConfig } from './config/env.validation';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule);
  const configService = app.get<ConfigService<EnvConfig, true>>(ConfigService);

  const corsOrigin = configService.get('CORS_ORIGIN', { infer: true });
  configureApp(app, corsOrigin);

  const swaggerConfig = new DocumentBuilder()
    .setTitle('FlowFarmaa API')
    .setDescription(
      'Hospital outpatient pharmacy & cold-chain REST API (educational portfolio project — fictional data only; not for clinical use).',
    )
    .setVersion('1.0.0')
    .addTag('Health', 'PostgreSQL and MongoDB readiness probes')
    .addTag('Auth', 'JWT login, patient registration, refresh-token rotation, and logout')
    .addTag('Pharmacies', 'Hospital pharmacy depots and configurable SLA targets')
    .addTag('Patients', 'Outpatient directory and recorded drug allergies')
    .addTag('Drugs', 'Formulary catalog with controlled and cold-chain metadata')
    .addTag('Inventory', 'Batch stock tracking, append-only ledger, and FEFO mutations')
    .addTag('Prescriptions', 'E-prescription workflow, safety overrides, and dual approval')
    .addTag('Pickup', 'Counter pickup slots, capacity locking, and patient bookings')
    .addTag('Cold Chain', 'IoT sensor ingest, excursion detection, and batch resolution')
    .addTag('Notifications', 'In-app user notifications for staff and outpatients')
    .addTag('Analytics', 'Pharmacy admin SLA, inventory risk, and cold-chain aggregations')
    .addBearerAuth(
      {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
        description: 'Paste JWT access token returned by /auth/login or /auth/register',
      },
      'access-token',
    )
    .build();

  const document = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup('api/docs', app, document);

  const port = configService.get('PORT', { infer: true });
  await app.listen(port, '0.0.0.0');
  Logger.log(`FlowFarmaa API listening on http://0.0.0.0:${port}`, 'Bootstrap');
}

void bootstrap();
