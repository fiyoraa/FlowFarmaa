import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import type { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { AnalyticsService } from './analytics.service';
import { AdminDashboardAnalyticsDto, AnalyticsDashboardQueryDto } from './dto/analytics.dto';

@ApiTags('Analytics')
@ApiBearerAuth('access-token')
@Controller('analytics')
export class AnalyticsController {
  constructor(private readonly analyticsService: AnalyticsService) {}

  @Get('dashboard')
  @Roles(UserRole.PHARMACY_ADMIN)
  @ApiOperation({
    summary:
      'Get operational pharmacy analytics (waiting time SLA, stock alerts, near-expiry value at risk, pickup utilization, controlled summary, and cold-chain timeline)',
  })
  @ApiOkResponse({ type: AdminDashboardAnalyticsDto })
  getDashboard(
    @CurrentUser() actor: AuthenticatedUser,
    @Query() query: AnalyticsDashboardQueryDto,
  ): Promise<AdminDashboardAnalyticsDto> {
    return this.analyticsService.getAdminDashboard(actor, query);
  }
}
