import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import type { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { AdjustStockDto } from './dto/adjust-stock.dto';
import { CreateBatchDto } from './dto/create-batch.dto';
import { DiscardBatchDto } from './dto/discard-batch.dto';
import {
  ListBatchesQueryDto,
  ListLedgerQueryDto,
  OverviewQueryDto,
} from './dto/inventory-queries.dto';
import {
  BatchDto,
  PaginatedBatchesResponseDto,
  PaginatedLedgerResponseDto,
  PaginatedOverviewResponseDto,
  StorageLocationSummaryDto,
} from './dto/inventory-responses.dto';
import { ReceiveStockDto } from './dto/receive-stock.dto';
import { UpdateBatchDto } from './dto/update-batch.dto';
import { InventoryService } from './inventory.service';

@ApiTags('Inventory')
@ApiBearerAuth('access-token')
@Controller('inventory')
export class InventoryController {
  constructor(private readonly inventoryService: InventoryService) {}

  @Get('overview')
  @Roles(UserRole.PHARMACIST, UserRole.PHARMACY_ADMIN)
  @ApiOperation({ summary: 'Get per-drug stock overview for the staff member pharmacy' })
  @ApiOkResponse({ type: PaginatedOverviewResponseDto })
  getOverview(
    @CurrentUser() actor: AuthenticatedUser,
    @Query() query: OverviewQueryDto,
  ): Promise<PaginatedOverviewResponseDto> {
    return this.inventoryService.getDrugStockOverview(actor, query);
  }

  @Get('storage-locations')
  @Roles(UserRole.PHARMACIST, UserRole.PHARMACY_ADMIN)
  @ApiOperation({ summary: 'List storage locations and refrigerators for the staff pharmacy' })
  @ApiOkResponse({ type: [StorageLocationSummaryDto] })
  listStorageLocations(
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<StorageLocationSummaryDto[]> {
    return this.inventoryService.listStorageLocations(actor);
  }

  @Get('batches')
  @Roles(UserRole.PHARMACIST, UserRole.PHARMACY_ADMIN)
  @ApiOperation({ summary: 'List batches for the staff pharmacy with filters and pagination' })
  @ApiOkResponse({ type: PaginatedBatchesResponseDto })
  listBatches(
    @CurrentUser() actor: AuthenticatedUser,
    @Query() query: ListBatchesQueryDto,
  ): Promise<PaginatedBatchesResponseDto> {
    return this.inventoryService.listBatches(actor, query);
  }

  @Get('batches/:id')
  @Roles(UserRole.PHARMACIST, UserRole.PHARMACY_ADMIN)
  @ApiOperation({ summary: 'Get batch details (facility-scoped)' })
  @ApiOkResponse({ type: BatchDto })
  getBatch(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<BatchDto> {
    return this.inventoryService.getBatchById(actor, id);
  }

  @Post('batches')
  @Roles(UserRole.PHARMACY_ADMIN)
  @ApiOperation({
    summary: 'Create a batch and record initial RECEIVE ledger entry (PHARMACY_ADMIN only)',
  })
  @ApiCreatedResponse({ type: BatchDto })
  createBatch(
    @CurrentUser() actor: AuthenticatedUser,
    @Body() dto: CreateBatchDto,
  ): Promise<BatchDto> {
    return this.inventoryService.createBatch(actor, dto);
  }

  @Patch('batches/:id')
  @Roles(UserRole.PHARMACY_ADMIN)
  @ApiOperation({ summary: 'Update non-quantity batch metadata (PHARMACY_ADMIN only)' })
  @ApiOkResponse({ type: BatchDto })
  updateBatch(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateBatchDto,
  ): Promise<BatchDto> {
    return this.inventoryService.updateBatchMetadata(actor, id, dto);
  }

  @Post('batches/:id/receive')
  @Roles(UserRole.PHARMACIST, UserRole.PHARMACY_ADMIN)
  @ApiOperation({ summary: 'Receive additional stock into a batch with RECEIVE ledger entry' })
  @ApiOkResponse({ type: BatchDto })
  receiveStock(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: ReceiveStockDto,
  ): Promise<BatchDto> {
    return this.inventoryService.receiveStockByActor(actor, id, dto);
  }

  @Post('batches/:id/adjust')
  @Roles(UserRole.PHARMACY_ADMIN)
  @ApiOperation({ summary: 'Adjust batch stock for stock opname (PHARMACY_ADMIN only)' })
  @ApiOkResponse({ type: BatchDto })
  adjustStock(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: AdjustStockDto,
  ): Promise<BatchDto> {
    return this.inventoryService.adjustBatchStock(actor, id, dto);
  }

  @Post('batches/:id/discard')
  @Roles(UserRole.PHARMACY_ADMIN)
  @ApiOperation({ summary: 'Discard remaining batch stock with DISCARD ledger entry' })
  @ApiOkResponse({ type: BatchDto })
  discardBatch(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: DiscardBatchDto,
  ): Promise<BatchDto> {
    return this.inventoryService.discardBatch(actor, id, dto);
  }

  @Get('ledger')
  @Roles(UserRole.PHARMACIST, UserRole.PHARMACY_ADMIN)
  @ApiOperation({ summary: 'Get append-only stock ledger history with filters and pagination' })
  @ApiOkResponse({ type: PaginatedLedgerResponseDto })
  listLedger(
    @CurrentUser() actor: AuthenticatedUser,
    @Query() query: ListLedgerQueryDto,
  ): Promise<PaginatedLedgerResponseDto> {
    return this.inventoryService.listLedgerEntries(actor, query);
  }
}
