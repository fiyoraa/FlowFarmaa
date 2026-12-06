import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { NotificationType, Prisma, UserRole } from '@prisma/client';
import type { AuthenticatedUser } from '../auth/auth.types';
import { ErrorCodes } from '../common/error-codes';
import { PrismaService } from '../database/prisma.service';
import type {
  ListNotificationsQueryDto,
  MarkAllReadResponseDto,
  NotificationItemDto,
  PaginatedNotificationsResponseDto,
} from './dto/notification.dto';

export interface CreateNotificationInput {
  userId: string;
  pharmacyId?: string | null;
  targetRole?: UserRole | null;
  type: NotificationType;
  title: string;
  message: string;
  relatedEntityType?: string | null;
  relatedEntityId?: string | null;
}

@Injectable()
export class NotificationsService {
  constructor(private readonly prisma: PrismaService) {}

  async listForUser(
    actor: AuthenticatedUser,
    query: ListNotificationsQueryDto,
  ): Promise<PaginatedNotificationsResponseDto> {
    const where: Prisma.NotificationWhereInput = {
      userId: actor.sub,
      ...(query.isRead !== undefined ? { isRead: query.isRead } : {}),
      ...(query.type ? { type: query.type } : {}),
    };

    const skip = (query.page - 1) * query.limit;
    const [items, total, unreadCount] = await Promise.all([
      this.prisma.notification.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip,
        take: query.limit,
      }),
      this.prisma.notification.count({ where }),
      this.prisma.notification.count({
        where: { userId: actor.sub, isRead: false },
      }),
    ]);

    return {
      items: items.map((item) => this.toDto(item)),
      unreadCount,
      meta: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / query.limit)),
      },
    };
  }

  async markAsRead(actor: AuthenticatedUser, notificationId: string): Promise<NotificationItemDto> {
    const existing = await this.prisma.notification.findUnique({
      where: { id: notificationId },
    });

    if (!existing) {
      throw new NotFoundException({
        code: ErrorCodes.NOTIFICATION_NOT_FOUND,
        message: 'Notification not found',
      });
    }

    if (existing.userId !== actor.sub) {
      throw new ForbiddenException({
        code: ErrorCodes.RESOURCE_ACCESS_DENIED,
        message: 'You cannot modify another user notification',
      });
    }

    if (existing.isRead) {
      return this.toDto(existing);
    }

    const updated = await this.prisma.notification.update({
      where: { id: notificationId },
      data: {
        isRead: true,
        readAt: new Date(),
      },
    });

    return this.toDto(updated);
  }

  async markAllAsRead(actor: AuthenticatedUser): Promise<MarkAllReadResponseDto> {
    const result = await this.prisma.notification.updateMany({
      where: {
        userId: actor.sub,
        isRead: false,
      },
      data: {
        isRead: true,
        readAt: new Date(),
      },
    });

    return { updatedCount: result.count };
  }

  async createManyTx(
    tx: Prisma.TransactionClient,
    inputs: CreateNotificationInput[],
  ): Promise<void> {
    if (inputs.length === 0) {
      return;
    }

    await tx.notification.createMany({
      data: inputs.map((item) => ({
        userId: item.userId,
        pharmacyId: item.pharmacyId ?? null,
        targetRole: item.targetRole ?? null,
        type: item.type,
        title: item.title,
        message: item.message,
        relatedEntityType: item.relatedEntityType ?? null,
        relatedEntityId: item.relatedEntityId ?? null,
      })),
    });
  }

  private toDto(record: {
    id: string;
    userId: string | null;
    pharmacyId: string | null;
    targetRole: UserRole | null;
    type: NotificationType;
    title: string;
    message: string;
    relatedEntityType: string | null;
    relatedEntityId: string | null;
    isRead: boolean;
    readAt: Date | null;
    createdAt: Date;
  }): NotificationItemDto {
    return {
      id: record.id,
      userId: record.userId,
      pharmacyId: record.pharmacyId,
      targetRole: record.targetRole,
      type: record.type,
      title: record.title,
      message: record.message,
      relatedEntityType: record.relatedEntityType,
      relatedEntityId: record.relatedEntityId,
      isRead: record.isRead,
      readAt: record.readAt,
      createdAt: record.createdAt,
    };
  }
}
