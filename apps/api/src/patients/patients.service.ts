import { Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { PrismaService } from '../database/prisma.service';
import type {
  ListPatientsQueryDto,
  PaginatedPatientsResponseDto,
  PatientSummaryDto,
} from './dto/patient-summary.dto';

@Injectable()
export class PatientsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(query: ListPatientsQueryDto): Promise<PaginatedPatientsResponseDto> {
    const where: Prisma.PatientWhereInput = {};
    if (query.search?.trim()) {
      const term = query.search.trim();
      where.OR = [
        { medicalRecordNumber: { contains: term, mode: 'insensitive' } },
        { fullName: { contains: term, mode: 'insensitive' } },
      ];
    }

    const skip = (query.page - 1) * query.limit;
    const [items, total] = await Promise.all([
      this.prisma.patient.findMany({
        where,
        include: {
          allergies: {
            select: {
              id: true,
              allergen: true,
              drugId: true,
              severity: true,
              reactionNote: true,
            },
            orderBy: { allergen: 'asc' },
          },
        },
        orderBy: { medicalRecordNumber: 'asc' },
        skip,
        take: query.limit,
      }),
      this.prisma.patient.count({ where }),
    ]);

    return {
      items: items.map((p) => ({
        id: p.id,
        medicalRecordNumber: p.medicalRecordNumber,
        fullName: p.fullName,
        dateOfBirth: p.dateOfBirth,
        phone: p.phone,
        allergies: p.allergies,
      })),
      meta: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / query.limit)),
      },
    };
  }

  async findById(id: string): Promise<PatientSummaryDto> {
    const patient = await this.prisma.patient.findUnique({
      where: { id },
      include: {
        allergies: {
          select: {
            id: true,
            allergen: true,
            drugId: true,
            severity: true,
            reactionNote: true,
          },
          orderBy: { allergen: 'asc' },
        },
      },
    });

    if (!patient) {
      throw new NotFoundException({
        code: 'PATIENT_NOT_FOUND',
        message: 'Patient not found',
      });
    }

    return {
      id: patient.id,
      medicalRecordNumber: patient.medicalRecordNumber,
      fullName: patient.fullName,
      dateOfBirth: patient.dateOfBirth,
      phone: patient.phone,
      allergies: patient.allergies,
    };
  }
}
