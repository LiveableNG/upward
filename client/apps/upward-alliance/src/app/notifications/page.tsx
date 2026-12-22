'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import { NotificationsCenter } from '@upward/ui';
import {
  useAllianceNotificationActions,
  useAllianceNotifications,
} from '@/features/alliance/hooks/useAllianceNotifications';

export default function AllianceNotificationsPage() {
  const router = useRouter();
  const { data, isLoading } = useAllianceNotifications();
  const { notifications = [], unreadCount = 0 } = data || {};
  const { markRead, markAllRead } = useAllianceNotificationActions();

  return (
    <NotificationsCenter
      notifications={notifications}
      unreadCount={unreadCount}
      isLoading={isLoading}
      title="Notifications"
      subtitle="Track leads, Total Package offers, signatures, team approvals, and commission payouts."
      backLabel="Back to Discover"
      onBack={() => router.push('/discover')}
      onMarkRead={(uuid) => markRead.mutate(uuid)}
      onMarkAllRead={() => markAllRead.mutate()}
      onNavigate={(url) => router.push(url)}
    />
  );
}
