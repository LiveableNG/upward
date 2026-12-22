import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../../../shared/infrastructure/prisma/prisma.service';

export type NotificationScope = 'pm' | 'alliance';

function buildScopeFilter(scope: NotificationScope) {
  if (scope === 'alliance') {
    return { type: { startsWith: 'ALLIANCE_' } };
  }
  return { NOT: { type: { startsWith: 'ALLIANCE_' } } };
}

function buildEmployeeFilter(scope: NotificationScope, employeeId?: number) {
  if (scope === 'alliance' && employeeId !== undefined) {
    return { OR: [{ employeeId: null }, { employeeId }] };
  }
  return { employeeId: employeeId !== undefined ? employeeId : null };
}

@Injectable()
export class GetPmNotificationsUseCase {
  constructor(private readonly prisma: PrismaService) {}

  async execute(pmId: number, employeeId?: number, scope: NotificationScope = 'pm') {
    const whereClause: any = {
      pmId,
      ...buildScopeFilter(scope),
      ...buildEmployeeFilter(scope, employeeId),
    };

    const [notifications, unreadCount] = await Promise.all([
      (this.prisma as any).upward_pm_notification.findMany({
        where: whereClause,
        orderBy: { createdAt: 'desc' },
        take: 50, // Keep list to a reasonable size
      }),
      (this.prisma as any).upward_pm_notification.count({
        where: { ...whereClause, isRead: false },
      }),
    ]);

    return {
      notifications,
      unreadCount,
    };
  }
}

@Injectable()
export class MarkPmNotificationReadUseCase {
  constructor(private readonly prisma: PrismaService) {}

  async execute(pmId: number, uuid: string, employeeId?: number) {
    const whereClause: any = {
      uuid,
      pmId,
      ...(employeeId !== undefined
        ? { OR: [{ employeeId: null }, { employeeId }] }
        : { employeeId: null }),
    };

    const notification = await (this.prisma as any).upward_pm_notification.findFirst({
      where: whereClause,
    });

    if (!notification) {
      throw new NotFoundException('Notification not found');
    }

    return (this.prisma as any).upward_pm_notification.update({
      where: { id: notification.id },
      data: { isRead: true, popupSeen: true },
    });
  }
}

@Injectable()
export class MarkAllPmNotificationsReadUseCase {
  constructor(private readonly prisma: PrismaService) {}

  async execute(pmId: number, employeeId?: number, scope: NotificationScope = 'pm') {
    const whereClause: any = {
      pmId,
      isRead: false,
      ...buildScopeFilter(scope),
      ...buildEmployeeFilter(scope, employeeId),
    };

    await (this.prisma as any).upward_pm_notification.updateMany({
      where: whereClause,
      data: { isRead: true },
    });
    return { success: true };
  }
}

@Injectable()
export class GetUnreadPmPopupsUseCase {
  constructor(private readonly prisma: PrismaService) {}

  async execute(pmId: number, employeeId?: number, scope: NotificationScope = 'pm') {
    const whereClause: any = {
      pmId,
      isPopup: true,
      popupSeen: false,
      ...buildScopeFilter(scope),
      ...buildEmployeeFilter(scope, employeeId),
    };

    const popups = await (this.prisma as any).upward_pm_notification.findMany({
      where: whereClause,
      orderBy: { createdAt: 'desc' },
    });

    if (popups.length > 0) {
      // Mark them as seen so they won't pop up again
      await (this.prisma as any).upward_pm_notification.updateMany({
        where: {
          id: { in: popups.map((p: any) => p.id) },
        },
        data: { popupSeen: true },
      });
    }

    return popups;
  }
}
