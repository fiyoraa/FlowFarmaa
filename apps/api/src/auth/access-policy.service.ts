import { ForbiddenException, Injectable } from '@nestjs/common';
import { AuditService } from '../audit/audit.service';
import type { AuthenticatedUser } from './auth.types';

@Injectable()
export class AccessPolicyService {
  constructor(private readonly auditService: AuditService) {}

  /**
   * Enforces facility scoping in the service layer: PHARMACIST and PHARMACY_ADMIN
   * users may only act on resources belonging to their own pharmacy depot.
   */
  async assertPharmacyScope(
    actor: AuthenticatedUser,
    targetPharmacyId: string,
    context: { entityType: string; entityId: string },
  ): Promise<void> {
    if (actor.role !== 'PHARMACIST' && actor.role !== 'PHARMACY_ADMIN') {
      return;
    }

    if (!actor.pharmacyId || actor.pharmacyId !== targetPharmacyId) {
      await this.auditService.log({
        actorUserId: actor.sub,
        actorRole: actor.role,
        pharmacyId: actor.pharmacyId,
        action: 'AUTHZ_CROSS_PHARMACY_DENIED',
        entityType: context.entityType,
        entityId: context.entityId,
        metadata: {
          actorPharmacyId: actor.pharmacyId,
          targetPharmacyId,
        },
      });

      throw new ForbiddenException({
        code: 'CROSS_PHARMACY_FORBIDDEN',
        message: 'You cannot access resources belonging to another pharmacy depot',
      });
    }
  }

  async assertPrescriptionReadAccess(
    actor: AuthenticatedUser,
    prescription: {
      id: string;
      pharmacyId: string;
      patientId: string;
      doctorId: string;
      patient?: { userId: string | null } | null;
    },
  ): Promise<void> {
    if (actor.role === 'PATIENT') {
      const ownsByPatientId = Boolean(
        actor.patientId && prescription.patientId === actor.patientId,
      );
      const ownsByUserId = prescription.patient?.userId === actor.sub;
      if (!ownsByPatientId && !ownsByUserId) {
        await this.auditService.log({
          actorUserId: actor.sub,
          actorRole: actor.role,
          action: 'AUTHZ_OWNERSHIP_DENIED',
          entityType: 'Prescription',
          entityId: prescription.id,
          metadata: {
            actorPatientId: actor.patientId,
            targetPatientId: prescription.patientId,
          },
        });

        throw new ForbiddenException({
          code: 'RESOURCE_ACCESS_DENIED',
          message: 'Patients can only access their own prescriptions',
        });
      }
      return;
    }

    if (actor.role === 'DOCTOR') {
      if (prescription.doctorId !== actor.sub) {
        await this.auditService.log({
          actorUserId: actor.sub,
          actorRole: actor.role,
          action: 'AUTHZ_OWNERSHIP_DENIED',
          entityType: 'Prescription',
          entityId: prescription.id,
          metadata: {
            actorDoctorId: actor.sub,
            targetDoctorId: prescription.doctorId,
          },
        });

        throw new ForbiddenException({
          code: 'RESOURCE_ACCESS_DENIED',
          message: 'Doctors can only access prescriptions they authored',
        });
      }
      return;
    }

    await this.assertPharmacyScope(actor, prescription.pharmacyId, {
      entityType: 'Prescription',
      entityId: prescription.id,
    });
  }
}
