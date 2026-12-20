'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import { NotificationsMenu as SharedNotificationsMenu } from '@upward/ui';
import { usePmNotifications, usePmNotificationActions } from '@/features/pm/hooks/usePmNotifications';

export function NotificationsMenu() {
  const router = useRouter();
  const { data: notifData } = usePmNotifications();
  const { notifications = [], unreadCount = 0 } = notifData || {};
  const { markRead, markAllRead } = usePmNotificationActions();

  return (
    <SharedNotificationsMenu
      notifications={notifications}
      unreadCount={unreadCount}
      onMarkRead={(uuid) => markRead.mutate(uuid)}
      onMarkAllRead={() => markAllRead.mutate()}
      onNavigate={(url) => router.push(url)}
      viewAllHref="/notifications"
    />
  );
}
