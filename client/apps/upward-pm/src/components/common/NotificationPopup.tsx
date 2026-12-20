'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import { NotificationPopup as SharedNotificationPopup } from '@upward/ui';
import { usePmPopups, usePmNotificationActions } from '@/features/pm/hooks/usePmNotifications';

export function NotificationPopup() {
  const router = useRouter();
  const { data: popups = [], refetch } = usePmPopups();
  const { markRead, markAllRead } = usePmNotificationActions();

  return (
    <SharedNotificationPopup
      popups={popups}
      defaultUrl="/dashboard"
      onMarkRead={(uuid) => markRead.mutate(uuid, { onSettled: () => refetch() })}
      onMarkAllRead={() => markAllRead.mutate(undefined, { onSettled: () => refetch() })}
      onNavigate={(url) => router.push(url)}
    />
  );
}
