'use client';

import React, { useMemo, useState } from 'react';
import { ArrowLeft, Check, Sparkles } from 'lucide-react';
import { cn } from '../../lib/utils';
import {
  cleanNotificationText,
  getNotificationTone,
  NotificationItem,
  renderNotificationIcon,
} from './NotificationsMenu';

export interface NotificationsCenterProps {
  notifications: NotificationItem[];
  unreadCount: number;
  isLoading?: boolean;
  onMarkRead: (uuid: string) => void;
  onMarkAllRead: () => void;
  onNavigate?: (url: string) => void;
  title?: string;
  subtitle?: string;
  backLabel?: string;
  onBack?: () => void;
  headerExtra?: React.ReactNode;
  emptyDescription?: string;
}

function formatTimestamp(dateStr: string): string {
  return new Date(dateStr).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function NotificationsCenter({
  notifications,
  unreadCount,
  isLoading = false,
  onMarkRead,
  onMarkAllRead,
  onNavigate,
  title = 'Notifications Hub',
  subtitle = 'Stay up to date with leads, offers, contracts, and payouts.',
  backLabel = 'Back',
  onBack,
  headerExtra,
  emptyDescription = 'You have no notifications right now. Important updates will appear here.',
}: NotificationsCenterProps) {
  const [filter, setFilter] = useState<'all' | 'unread'>('all');

  const visibleList = useMemo(() => {
    if (filter === 'unread') {
      return notifications.filter((n) => !n.isRead);
    }
    return notifications;
  }, [notifications, filter]);

  return (
    <div className="upward-notif-hub">
      <header className="upward-notif-hub__header">
        {onBack && (
          <button type="button" onClick={onBack} className="upward-notif-hub__back-btn">
            <ArrowLeft size={15} />
            {backLabel}
          </button>
        )}

        <div className="upward-notif-hub__title-row">
          <div>
            <h1 className="upward-notif-hub__title">{title}</h1>
            <p className="upward-notif-hub__desc">{subtitle}</p>
          </div>
          {unreadCount > 0 && (
            <button type="button" onClick={onMarkAllRead} className="btn btn--primary">
              <Check size={15} />
              Mark all as read
            </button>
          )}
        </div>
      </header>

      {headerExtra}

      <div className="upward-notif-hub__filters">
        <button
          type="button"
          className={cn(
            'upward-notif-hub__filter-btn',
            filter === 'all' && 'upward-notif-hub__filter-btn--active',
          )}
          onClick={() => setFilter('all')}
        >
          All ({notifications.length})
        </button>
        <button
          type="button"
          className={cn(
            'upward-notif-hub__filter-btn',
            filter === 'unread' && 'upward-notif-hub__filter-btn--active',
          )}
          onClick={() => setFilter('unread')}
        >
          Unread ({unreadCount})
        </button>
      </div>

      <main className="upward-notif-hub__card">
        {isLoading ? (
          <div className="upward-notif-hub__empty">
            <p>Loading your notifications...</p>
          </div>
        ) : visibleList.length === 0 ? (
          <div className="upward-notif-hub__empty">
            <div className="upward-notif-hub__empty-icon">
              <Sparkles size={26} />
            </div>
            <h2>All Caught Up!</h2>
            <p>{emptyDescription}</p>
          </div>
        ) : (
          visibleList.map((notif) => {
            const tone = getNotificationTone(notif.type);
            return (
              <div
                key={notif.uuid}
                role="button"
                tabIndex={0}
                className={cn(
                  'upward-notif-hub__row',
                  !notif.isRead && 'upward-notif-hub__row--unread',
                )}
                onClick={() => {
                  if (!notif.isRead) onMarkRead(notif.uuid);
                  if (notif.url) onNavigate?.(notif.url);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    if (!notif.isRead) onMarkRead(notif.uuid);
                    if (notif.url) onNavigate?.(notif.url);
                  }
                }}
              >
                <div className={cn('upward-notif__item-icon', `upward-notif__item-icon--${tone}`)}>
                  {renderNotificationIcon(notif.type, 18)}
                </div>

                <div className="upward-notif-hub__row-body">
                  <div className="upward-notif-hub__row-meta">
                    <h3 className="upward-notif-hub__row-title">
                      {cleanNotificationText(notif.title)}
                    </h3>
                    <span className="upward-notif-hub__row-time">
                      {formatTimestamp(notif.createdAt)}
                    </span>
                  </div>
                  <p className="upward-notif-hub__row-msg">
                    {cleanNotificationText(notif.message)}
                  </p>
                </div>

                {!notif.isRead && (
                  <div className="upward-notif-hub__row-actions">
                    <div className="upward-notif__item-dot" />
                    <button
                      type="button"
                      className="upward-notif-hub__mark-btn"
                      onClick={(e) => {
                        e.stopPropagation();
                        onMarkRead(notif.uuid);
                      }}
                      title="Mark as read"
                    >
                      <Check size={14} />
                    </button>
                  </div>
                )}
              </div>
            );
          })
        )}
      </main>
    </div>
  );
}
