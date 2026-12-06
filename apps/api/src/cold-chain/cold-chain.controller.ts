import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiHeader,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import type { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Public } from '../auth/decorators/public.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { ColdChainService } from './cold-chain.service';
import { CurrentRefrigerator } from './decorators/current-refrigerator.decorator';
import {
  CreateRefrigeratorDto,
  CreateRefrigeratorResponseDto,
  ExcursionEventDto,
  IngestReadingsDto,
  IngestReadingsResponseDto,
  ListExcursionsQueryDto,
  ListReadingsQueryDto,
  PaginatedExcursionsResponseDto,
  RefrigeratorSummaryDto,
  ResolveExcursionBatchDto,
  TemperatureLogDto,
} from './dto/cold-chain.dto';
import { type AuthenticatedRefrigerator, SensorApiKeyGuard } from './guards/sensor-api-key.guard';

@ApiTags('Cold Chain')
@Controller('cold-chain')
export class ColdChainController {
  constructor(private readonly coldChainService: ColdChainService) {}

  @Public()
  @UseGuards(SensorApiKeyGuard)
  @Post('readings')
  @HttpCode(HttpStatus.CREATED)
  @ApiHeader({
    name: 'x-sensor-key',
    description: 'Per-refrigerator IoT sensor API key',
    required: true,
  })
  @ApiOperation({
    summary: 'Ingest one or more refrigerator temperature readings (sensor API key auth)',
  })
  @ApiCreatedResponse({ type: IngestReadingsResponseDto })
  ingestReadings(
    @CurrentRefrigerator() refrigerator: AuthenticatedRefrigerator,
    @Body() dto: IngestReadingsDto,
  ): Promise<IngestReadingsResponseDto> {
    return this.coldChainService.ingestReadings(refrigerator, dto);
  }

  @Get('refrigerators')
  @ApiBearerAuth('access-token')
  @Roles(UserRole.PHARMACIST, UserRole.PHARMACY_ADMIN)
  @ApiOperation({ summary: 'List refrigerators in the staff member pharmacy depot' })
  @ApiOkResponse({ type: [RefrigeratorSummaryDto] })
  listRefrigerators(@CurrentUser() actor: AuthenticatedUser): Promise<RefrigeratorSummaryDto[]> {
    return this.coldChainService.listRefrigerators(actor);
  }

  @Post('refrigerators')
  @ApiBearerAuth('access-token')
  @Roles(UserRole.PHARMACY_ADMIN)
  @ApiOperation({ summary: 'Create a refrigerator and provision its x-sensor-key' })
  @ApiCreatedResponse({ type: CreateRefrigeratorResponseDto })
  createRefrigerator(
    @CurrentUser() actor: AuthenticatedUser,
    @Body() dto: CreateRefrigeratorDto,
  ): Promise<CreateRefrigeratorResponseDto> {
    return this.coldChainService.createRefrigerator(actor, dto);
  }

  @Get('refrigerators/:id/readings')
  @ApiBearerAuth('access-token')
  @Roles(UserRole.PHARMACIST, UserRole.PHARMACY_ADMIN)
  @ApiOperation({ summary: 'List temperature readings for a refrigerator from MongoDB' })
  @ApiOkResponse({ type: [TemperatureLogDto] })
  listReadings(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Query() query: ListReadingsQueryDto,
  ): Promise<TemperatureLogDto[]> {
    return this.coldChainService.listReadings(actor, id, query);
  }

  @Get('excursions')
  @ApiBearerAuth('access-token')
  @Roles(UserRole.PHARMACIST, UserRole.PHARMACY_ADMIN)
  @ApiOperation({ summary: 'List cold-chain excursions for the staff pharmacy depot' })
  @ApiOkResponse({ type: PaginatedExcursionsResponseDto })
  listExcursions(
    @CurrentUser() actor: AuthenticatedUser,
    @Query() query: ListExcursionsQueryDto,
  ): Promise<PaginatedExcursionsResponseDto> {
    return this.coldChainService.listExcursions(actor, query);
  }

  @Get('excursions/:id')
  @ApiBearerAuth('access-token')
  @Roles(UserRole.PHARMACIST, UserRole.PHARMACY_ADMIN)
  @ApiOperation({ summary: 'Get cold-chain excursion details' })
  @ApiOkResponse({ type: ExcursionEventDto })
  getExcursionById(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id') id: string,
  ): Promise<ExcursionEventDto> {
    return this.coldChainService.getExcursionById(actor, id);
  }

  @Post('excursions/:id/batches/:batchId/resolve')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth('access-token')
  @Roles(UserRole.PHARMACY_ADMIN)
  @ApiOperation({
    summary: 'Resolve a quarantined batch in an excursion (DISCARD or RELEASE)',
  })
  @ApiOkResponse({ type: ExcursionEventDto })
  resolveExcursionBatch(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id') id: string,
    @Param('batchId', new ParseUUIDPipe()) batchId: string,
    @Body() dto: ResolveExcursionBatchDto,
  ): Promise<ExcursionEventDto> {
    return this.coldChainService.resolveExcursionBatch(actor, id, batchId, dto);
  }
}
