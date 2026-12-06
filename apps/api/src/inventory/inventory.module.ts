import { Module } from '@nestjs/common';
import { InventorySchedulerService } from './inventory-scheduler.service';
import { InventoryController } from './inventory.controller';
import { InventoryService } from './inventory.service';

@Module({
  controllers: [InventoryController],
  providers: [InventoryService, InventorySchedulerService],
  exports: [InventoryService, InventorySchedulerService],
})
export class InventoryModule {}
