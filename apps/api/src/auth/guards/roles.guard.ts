import {
  ForbiddenException,
  Injectable,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { UserRole } from '@prisma/client';
import { AuditService } from '../../audit/audit.service';
import type { RequestWithUser } from '../auth.types';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';
import { ROLES_KEY } from '../decorators/roles.decorator';

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly auditService: AuditService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) {
      return true;
    }

    const requiredRoles = this.reflector.getAllAndOverride<UserRole[] | undefined>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!requiredRoles || requiredRoles.length === 0) {
      return true;
    }

    const request = context.switchToHttp().getRequest<RequestWithUser>();
    const user = request.user;
    if (!user || !requiredRoles.includes(user.role)) {
      await this.auditService.log({
        actorUserId: user?.sub ?? null,
        actorRole: user?.role ?? null,
        pharmacyId: user?.pharmacyId ?? null,
        action: 'AUTHZ_ROLE_DENIED',
        entityType: 'Route',
        entityId: `${request.method ?? 'UNKNOWN'} ${request.path ?? '/'}`,
        metadata: {
          requiredRoles,
          actualRole: user?.role ?? null,
        },
      });

      throw new ForbiddenException({
        code: 'ROLE_FORBIDDEN',
        message: 'Insufficient role permissions for this action',
      });
    }

    return true;
  }
}
