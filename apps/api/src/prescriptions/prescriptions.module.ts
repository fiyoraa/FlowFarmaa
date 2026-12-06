import { Module } from '@nestjs/common';
import { InventoryModule } from '../inventory/inventory.module';
import { PrescriptionsSchedulerService } from './prescriptions-scheduler.service';
import { PrescriptionsController } from './prescriptions.controller';
import { PrescriptionsService } from './prescriptions.service';

@Module({
  imports: [InventoryModule],
  controllers: [PrescriptionsController],
  providers: [PrescriptionsService, PrescriptionsSchedulerService],
  exports: [PrescriptionsService, PrescriptionsSchedulerService],
})
export class PrescriptionsModule {}
