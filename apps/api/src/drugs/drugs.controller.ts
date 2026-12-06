import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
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
import { DrugsService } from './drugs.service';
import { CreateDrugDto } from './dto/create-drug.dto';
import { DrugResponseDto, PaginatedDrugsResponseDto } from './dto/drug-response.dto';
import { ListDrugsQueryDto } from './dto/list-drugs-query.dto';
import { UpdateDrugDto } from './dto/update-drug.dto';

@ApiTags('Drugs')
@ApiBearerAuth('access-token')
@Controller('drugs')
export class DrugsController {
  constructor(private readonly drugsService: DrugsService) {}

  @Get()
  @Roles(UserRole.DOCTOR, UserRole.PHARMACIST, UserRole.PHARMACY_ADMIN)
  @ApiOperation({ summary: 'List formulary drugs with search and pagination' })
  @ApiOkResponse({ type: PaginatedDrugsResponseDto })
  list(@Query() query: ListDrugsQueryDto): Promise<PaginatedDrugsResponseDto> {
    return this.drugsService.list(query);
  }

  @Get(':id')
  @Roles(UserRole.DOCTOR, UserRole.PHARMACIST, UserRole.PHARMACY_ADMIN)
  @ApiOperation({ summary: 'Get a single drug by ID' })
  @ApiOkResponse({ type: DrugResponseDto })
  findOne(@Param('id', new ParseUUIDPipe()) id: string): Promise<DrugResponseDto> {
    return this.drugsService.findById(id);
  }

  @Post()
  @Roles(UserRole.PHARMACY_ADMIN)
  @ApiOperation({ summary: 'Create a new drug in the formulary (PHARMACY_ADMIN only)' })
  @ApiCreatedResponse({ type: DrugResponseDto })
  create(
    @CurrentUser() actor: AuthenticatedUser,
    @Body() dto: CreateDrugDto,
  ): Promise<DrugResponseDto> {
    return this.drugsService.create(actor, dto);
  }

  @Patch(':id')
  @Roles(UserRole.PHARMACY_ADMIN)
  @ApiOperation({ summary: 'Update a formulary drug (PHARMACY_ADMIN only)' })
  @ApiOkResponse({ type: DrugResponseDto })
  update(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateDrugDto,
  ): Promise<DrugResponseDto> {
    return this.drugsService.update(actor, id, dto);
  }

  @Delete(':id')
  @Roles(UserRole.PHARMACY_ADMIN)
  @ApiOperation({ summary: 'Soft-deactivate a formulary drug (PHARMACY_ADMIN only)' })
  @ApiOkResponse({ type: DrugResponseDto })
  deactivate(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<DrugResponseDto> {
    return this.drugsService.deactivate(actor, id);
  }
}
