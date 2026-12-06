import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { AuditService } from '../audit/audit.service';
import type { AuthenticatedUser } from '../auth/auth.types';
import { PrismaService } from '../database/prisma.service';
import type { CreateDrugDto } from './dto/create-drug.dto';
import {
  type DrugResponseDto,
  type PaginatedDrugsResponseDto,
  toDrugResponseDto,
} from './dto/drug-response.dto';
import type { ListDrugsQueryDto } from './dto/list-drugs-query.dto';
import type { UpdateDrugDto } from './dto/update-drug.dto';

@Injectable()
export class DrugsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async list(query: ListDrugsQueryDto): Promise<PaginatedDrugsResponseDto> {
    const where: Prisma.DrugWhereInput = {};
    if (!query.includeInactive) {
      where.isActive = true;
    }
    if (query.isControlled !== undefined) {
      where.isControlled = query.isControlled;
    }
    if (query.requiresColdChain !== undefined) {
      where.requiresColdChain = query.requiresColdChain;
    }
    if (query.search?.trim()) {
      const term = query.search.trim();
      where.OR = [
        { genericName: { contains: term, mode: 'insensitive' } },
        { sku: { contains: term, mode: 'insensitive' } },
        { drugClass: { contains: term, mode: 'insensitive' } },
      ];
    }

    const skip = (query.page - 1) * query.limit;
    const [items, total] = await Promise.all([
      this.prisma.drug.findMany({
        where,
        orderBy: [{ genericName: 'asc' }, { strength: 'asc' }],
        skip,
        take: query.limit,
      }),
      this.prisma.drug.count({ where }),
    ]);

    return {
      items: items.map(toDrugResponseDto),
      meta: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / query.limit)),
      },
    };
  }

  async findById(id: string): Promise<DrugResponseDto> {
    const drug = await this.prisma.drug.findUnique({ where: { id } });
    if (!drug) {
      throw new NotFoundException({
        code: 'DRUG_NOT_FOUND',
        message: 'Drug not found',
      });
    }
    return toDrugResponseDto(drug);
  }

  async create(actor: AuthenticatedUser, dto: CreateDrugDto): Promise<DrugResponseDto> {
    const isControlled = dto.isControlled ?? false;
    const maxControlledQuantity = dto.maxControlledQuantity ?? null;
    this.validateControlledInvariant(isControlled, maxControlledQuantity);

    const normalizedSku = dto.sku.trim().toUpperCase();
    const normalizedName = dto.genericName.trim();
    const normalizedStrength = dto.strength.trim();
    const normalizedClass = dto.drugClass.trim().toUpperCase();

    const existingSku = await this.prisma.drug.findUnique({
      where: { sku: normalizedSku },
      select: { id: true },
    });
    if (existingSku) {
      throw new ConflictException({
        code: 'DRUG_SKU_CONFLICT',
        message: `A drug with SKU "${normalizedSku}" already exists`,
      });
    }

    const existingVariant = await this.prisma.drug.findFirst({
      where: {
        genericName: normalizedName,
        form: dto.form,
        strength: normalizedStrength,
      },
      select: { id: true },
    });
    if (existingVariant) {
      throw new ConflictException({
        code: 'DRUG_ALREADY_EXISTS',
        message: `Drug "${normalizedName} (${dto.form}, ${normalizedStrength})" already exists`,
      });
    }

    const created = await this.prisma.drug.create({
      data: {
        sku: normalizedSku,
        genericName: normalizedName,
        form: dto.form,
        strength: normalizedStrength,
        unit: dto.unit?.trim() ?? 'unit',
        drugClass: normalizedClass,
        isControlled,
        maxControlledQuantity,
        requiresColdChain: dto.requiresColdChain ?? false,
        reorderLevel: dto.reorderLevel ?? 20,
        unitPrice: (dto.unitPrice ?? 0).toFixed(2),
      },
    });

    const result = toDrugResponseDto(created);
    await this.auditService.log({
      actorUserId: actor.sub,
      actorRole: actor.role,
      pharmacyId: actor.pharmacyId,
      action: 'DRUG_CREATED',
      entityType: 'Drug',
      entityId: result.id,
      after: result as unknown as Record<string, unknown>,
    });

    return result;
  }

  async update(actor: AuthenticatedUser, id: string, dto: UpdateDrugDto): Promise<DrugResponseDto> {
    const existing = await this.prisma.drug.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException({
        code: 'DRUG_NOT_FOUND',
        message: 'Drug not found',
      });
    }

    const nextIsControlled = dto.isControlled ?? existing.isControlled;
    const nextMaxControlled =
      dto.maxControlledQuantity !== undefined
        ? dto.maxControlledQuantity
        : nextIsControlled
          ? existing.maxControlledQuantity
          : null;

    this.validateControlledInvariant(nextIsControlled, nextMaxControlled);

    const nextSku = dto.sku ? dto.sku.trim().toUpperCase() : existing.sku;
    if (nextSku !== existing.sku) {
      const conflictSku = await this.prisma.drug.findUnique({
        where: { sku: nextSku },
        select: { id: true },
      });
      if (conflictSku && conflictSku.id !== id) {
        throw new ConflictException({
          code: 'DRUG_SKU_CONFLICT',
          message: `A drug with SKU "${nextSku}" already exists`,
        });
      }
    }

    const nextName = dto.genericName ? dto.genericName.trim() : existing.genericName;
    const nextForm = dto.form ?? existing.form;
    const nextStrength = dto.strength ? dto.strength.trim() : existing.strength;

    const variantConflict = await this.prisma.drug.findFirst({
      where: {
        genericName: nextName,
        form: nextForm,
        strength: nextStrength,
      },
      select: { id: true },
    });
    if (variantConflict && variantConflict.id !== id) {
      throw new ConflictException({
        code: 'DRUG_ALREADY_EXISTS',
        message: `Drug "${nextName} (${nextForm}, ${nextStrength})" already exists`,
      });
    }

    const updated = await this.prisma.drug.update({
      where: { id },
      data: {
        sku: nextSku,
        genericName: nextName,
        form: nextForm,
        strength: nextStrength,
        unit: dto.unit ? dto.unit.trim() : existing.unit,
        drugClass: dto.drugClass ? dto.drugClass.trim().toUpperCase() : existing.drugClass,
        isControlled: nextIsControlled,
        maxControlledQuantity: nextMaxControlled,
        requiresColdChain: dto.requiresColdChain ?? existing.requiresColdChain,
        reorderLevel: dto.reorderLevel ?? existing.reorderLevel,
        unitPrice: dto.unitPrice !== undefined ? dto.unitPrice.toFixed(2) : existing.unitPrice,
        isActive: dto.isActive ?? existing.isActive,
      },
    });

    const beforeDto = toDrugResponseDto(existing);
    const afterDto = toDrugResponseDto(updated);

    await this.auditService.log({
      actorUserId: actor.sub,
      actorRole: actor.role,
      pharmacyId: actor.pharmacyId,
      action: 'DRUG_UPDATED',
      entityType: 'Drug',
      entityId: id,
      before: beforeDto as unknown as Record<string, unknown>,
      after: afterDto as unknown as Record<string, unknown>,
    });

    return afterDto;
  }

  async deactivate(actor: AuthenticatedUser, id: string): Promise<DrugResponseDto> {
    const existing = await this.prisma.drug.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException({
        code: 'DRUG_NOT_FOUND',
        message: 'Drug not found',
      });
    }

    const updated = await this.prisma.drug.update({
      where: { id },
      data: { isActive: false },
    });

    const beforeDto = toDrugResponseDto(existing);
    const afterDto = toDrugResponseDto(updated);

    await this.auditService.log({
      actorUserId: actor.sub,
      actorRole: actor.role,
      pharmacyId: actor.pharmacyId,
      action: 'DRUG_DEACTIVATED',
      entityType: 'Drug',
      entityId: id,
      before: beforeDto as unknown as Record<string, unknown>,
      after: afterDto as unknown as Record<string, unknown>,
    });

    return afterDto;
  }

  private validateControlledInvariant(
    isControlled: boolean,
    maxControlledQuantity: number | null,
  ): void {
    if (!isControlled && maxControlledQuantity !== null) {
      throw new BadRequestException({
        code: 'VALIDATION_ERROR',
        message: 'maxControlledQuantity can only be set when isControlled is true',
      });
    }
    if (isControlled && maxControlledQuantity !== null && maxControlledQuantity <= 0) {
      throw new BadRequestException({
        code: 'VALIDATION_ERROR',
        message: 'maxControlledQuantity must be greater than 0',
      });
    }
  }
}
