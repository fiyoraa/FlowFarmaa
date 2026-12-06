import { Module } from '@nestjs/common';
import { InventoryModule } from '../inventory/inventory.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { ColdChainController } from './cold-chain.controller';
import { ColdChainService } from './cold-chain.service';
import { SensorApiKeyGuard } from './guards/sensor-api-key.guard';

@Module({
  imports: [InventoryModule, NotificationsModule],
  controllers: [ColdChainController],
  providers: [ColdChainService, SensorApiKeyGuard],
  exports: [ColdChainService],
})
export class ColdChainModule {}
