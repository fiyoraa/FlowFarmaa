import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../database/prisma.service';

@Injectable()
export class PickupSchedulerService {
  private readonly logger = new Logger(PickupSchedulerService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  @Cron(CronExpression.EVERY_10_MINUTES)
  async handleCron(): Promise<void> {
    if (process.env.NODE_ENV === 'test') return;
    await this.markPastConfirmedBookingsNoShow(new Date());
  }

  /**
   * Business Rule 13: Marks past CONFIRMED pickup bookings as NO_SHOW once the slot window ends.
   */
  async markPastConfirmedBookingsNoShow(now: Date = new Date()): Promise<number> {
    const expiredBookings = await this.prisma.pickupBooking.findMany({
      where: {
        status: 'CONFIRMED',
        slot: {
          endTime: { lte: now },
        },
      },
      include: {
        slot: {
          include: {
            counter: { select: { pharmacyId: true } },
          },
        },
      },
    });

    let markedCount = 0;

    for (const booking of expiredBookings) {
      const updated = await this.prisma.pickupBooking.updateMany({
        where: { id: booking.id, status: 'CONFIRMED' },
        data: { status: 'NO_SHOW' },
      });

      if (updated.count === 1) {
        markedCount += 1;
        await this.auditService.log({
          actorUserId: null,
          actorRole: 'SYSTEM',
          pharmacyId: booking.slot.counter.pharmacyId,
          action: 'PICKUP_BOOKING_NO_SHOW',
          entityType: 'PickupBooking',
          entityId: booking.id,
          before: { status: 'CONFIRMED' },
          after: { status: 'NO_SHOW' },
        });
      }
    }

    if (markedCount > 0) {
      this.logger.log(`Marked ${markedCount} past pickup booking(s) as NO_SHOW.`);
    }
    return markedCount;
  }
}
