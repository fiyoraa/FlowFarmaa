import { Injectable } from '@nestjs/common';
import { InjectConnection } from '@nestjs/mongoose';
import type { Connection } from 'mongoose';
import { PrismaService } from '../database/prisma.service';
import type { HealthResponseDto, ServiceStatusDto } from './dto/health-response.dto';

@Injectable()
export class HealthService {
  constructor(
    private readonly prisma: PrismaService,
    @InjectConnection() private readonly mongoConnection: Connection,
  ) {}

  async check(): Promise<HealthResponseDto> {
    const [postgres, mongodb] = await Promise.all([this.checkPostgres(), this.checkMongo()]);
    const allUp = postgres.status === 'up' && mongodb.status === 'up';

    return {
      status: allUp ? 'ok' : 'degraded',
      timestamp: new Date().toISOString(),
      services: {
        api: { status: 'up' },
        postgres,
        mongodb,
      },
    };
  }

  private async checkPostgres(): Promise<ServiceStatusDto> {
    const startedAt = Date.now();
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      return {
        status: 'up',
        latencyMs: Date.now() - startedAt,
      };
    } catch {
      return {
        status: 'down',
        message: 'PostgreSQL unreachable',
      };
    }
  }

  private async checkMongo(): Promise<ServiceStatusDto> {
    const startedAt = Date.now();
    try {
      if (this.mongoConnection.readyState !== 1 || !this.mongoConnection.db) {
        return {
          status: 'down',
          message: 'MongoDB unreachable',
        };
      }
      await this.mongoConnection.db.admin().ping();
      return {
        status: 'up',
        latencyMs: Date.now() - startedAt,
      };
    } catch {
      return {
        status: 'down',
        message: 'MongoDB unreachable',
      };
    }
  }
}
