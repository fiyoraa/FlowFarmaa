import { Injectable, NotFoundException } from '@nestjs/common';
import { AccessPolicyService } from '../auth/access-policy.service';
import type { AuthenticatedUser } from '../auth/auth.types';
import { PrismaService } from '../database/prisma.service';
import type { PharmacySummaryDto } from './dto/pharmacy-summary.dto';

@Injectable()
export class PharmaciesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly accessPolicy: AccessPolicyService,
  ) {}

  async listActive(): Promise<PharmacySummaryDto[]> {
    return this.prisma.pharmacy.findMany({
      where: { isActive: true },
      select: {
        id: true,
        code: true,
        name: true,
        hospitalName: true,
        location: true,
        isActive: true,
      },
      orderBy: { code: 'asc' },
    });
  }

  async findByIdForStaff(id: string, actor: AuthenticatedUser): Promise<PharmacySummaryDto> {
    await this.accessPolicy.assertPharmacyScope(actor, id, {
      entityType: 'Pharmacy',
      entityId: id,
    });

    const pharmacy = await this.prisma.pharmacy.findUnique({
      where: { id },
      select: {
        id: true,
        code: true,
        name: true,
        hospitalName: true,
        location: true,
        isActive: true,
      },
    });

    if (!pharmacy) {
      throw new NotFoundException({
        code: 'PHARMACY_NOT_FOUND',
        message: 'Pharmacy depot not found',
      });
    }

    return pharmacy;
  }
}
