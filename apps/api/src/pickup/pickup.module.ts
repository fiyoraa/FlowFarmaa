import { Module } from '@nestjs/common';
import { PickupSchedulerService } from './pickup-scheduler.service';
import { PickupController } from './pickup.controller';
import { PickupService } from './pickup.service';

@Module({
  controllers: [PickupController],
  providers: [PickupService, PickupSchedulerService],
  exports: [PickupService, PickupSchedulerService],
})
export class PickupModule {}
