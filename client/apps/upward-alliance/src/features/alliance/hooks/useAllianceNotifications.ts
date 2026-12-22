'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { request } from '@/lib/api-client';
import type { NotificationItem } from '@upward/ui';

export interface AllianceNotificationsResponse {
  notifications: NotificationItem[];
  unreadCount: number;
}

export function useAllianceNotifications(enabled = true) {
  return useQuery<AllianceNotificationsResponse>({
    queryKey: ['alliance-notifications'],
    queryFn: async () => {
      const res = await request<any>('/pm/alliance/notifications', { method: 'GET' });
      return (res?.data ?? res ?? { notifications: [], unreadCount: 0 }) as AllianceNotificationsResponse;
    },
    enabled,
    refetchInterval: 30000,
  });
}

export function useAllianceNotificationPopups(enabled = true) {
  return useQuery<NotificationItem[]>({
    queryKey: ['alliance-notification-popups'],
    queryFn: async () => {
      const res = await request<any>('/pm/alliance/notifications/popups', { method: 'GET' });
      return (res?.data ?? res ?? []) as NotificationItem[];
    },
    enabled,
    refetchInterval: 60000,
    refetchOnWindowFocus: true,
  });
}

export function useAllianceNotificationActions() {
  const queryClient = useQueryClient();

  const markRead = useMutation({
    mutationFn: async (uuid: string) => {
      return request(`/pm/alliance/notifications/${uuid}/read`, {
        method: 'PATCH',
        body: JSON.stringify({}),
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['alliance-notifications'] });
      queryClient.invalidateQueries({ queryKey: ['alliance-notification-popups'] });
    },
  });

  const markAllRead = useMutation({
    mutationFn: async () => {
      return request('/pm/alliance/notifications/read-all', {
        method: 'POST',
        body: JSON.stringify({}),
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['alliance-notifications'] });
      queryClient.invalidateQueries({ queryKey: ['alliance-notification-popups'] });
    },
  });

  return { markRead, markAllRead };
}
