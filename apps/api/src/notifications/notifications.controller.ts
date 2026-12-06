import { Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import type { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import {
  ListNotificationsQueryDto,
  MarkAllReadResponseDto,
  NotificationItemDto,
  PaginatedNotificationsResponseDto,
} from './dto/notification.dto';
import { NotificationsService } from './notifications.service';

@ApiTags('Notifications')
@ApiBearerAuth('access-token')
@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @Get()
  @Roles(UserRole.PATIENT, UserRole.DOCTOR, UserRole.PHARMACIST, UserRole.PHARMACY_ADMIN)
  @ApiOperation({ summary: 'List in-app notifications for the current user' })
  @ApiOkResponse({ type: PaginatedNotificationsResponseDto })
  listMine(
    @CurrentUser() actor: AuthenticatedUser,
    @Query() query: ListNotificationsQueryDto,
  ): Promise<PaginatedNotificationsResponseDto> {
    return this.notificationsService.listForUser(actor, query);
  }

  @Patch(':id/read')
  @Roles(UserRole.PATIENT, UserRole.DOCTOR, UserRole.PHARMACIST, UserRole.PHARMACY_ADMIN)
  @ApiOperation({ summary: 'Mark one notification as read' })
  @ApiOkResponse({ type: NotificationItemDto })
  markAsRead(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<NotificationItemDto> {
    return this.notificationsService.markAsRead(actor, id);
  }

  @Post('read-all')
  @Roles(UserRole.PATIENT, UserRole.DOCTOR, UserRole.PHARMACIST, UserRole.PHARMACY_ADMIN)
  @ApiOperation({ summary: 'Mark all unread notifications for the current user as read' })
  @ApiOkResponse({ type: MarkAllReadResponseDto })
  markAllAsRead(@CurrentUser() actor: AuthenticatedUser): Promise<MarkAllReadResponseDto> {
    return this.notificationsService.markAllAsRead(actor);
  }
}
