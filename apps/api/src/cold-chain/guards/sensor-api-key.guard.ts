import { createHash } from 'node:crypto';
import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import type { Refrigerator } from '@prisma/client';
import { ErrorCodes } from '../../common/error-codes';
import { PrismaService } from '../../database/prisma.service';

export type AuthenticatedRefrigerator = Refrigerator;

interface RequestWithRefrigerator {
  headers: Record<string, string | string[] | undefined>;
  refrigerator?: AuthenticatedRefrigerator;
}

export function hashSensorApiKey(rawKey: string): string {
  return createHash('sha256').update(rawKey).digest('hex');
}

@Injectable()
export class SensorApiKeyGuard implements CanActivate {
  constructor(private readonly prisma: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<RequestWithRefrigerator>();
    const rawHeader = request.headers['x-sensor-key'];
    const rawKey = Array.isArray(rawHeader) ? rawHeader[0] : rawHeader;

    if (!rawKey || !rawKey.trim()) {
      throw new UnauthorizedException({
        code: ErrorCodes.INVALID_SENSOR_KEY,
        message: 'Missing x-sensor-key header',
      });
    }

    const sensorApiKeyHash = hashSensorApiKey(rawKey.trim());
    const refrigerator = await this.prisma.refrigerator.findFirst({
      where: {
        sensorApiKeyHash,
        isActive: true,
      },
    });

    if (!refrigerator) {
      throw new UnauthorizedException({
        code: ErrorCodes.INVALID_SENSOR_KEY,
        message: 'Invalid or inactive refrigerator sensor key',
      });
    }

    request.refrigerator = refrigerator;
    return true;
  }
}
