'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Bell,
  Calendar,
  Check,
  CheckCircle2,
  Coins,
  FileSignature,
  Sparkles,
  Users,
} from 'lucide-react';
import { cn } from '../../lib/utils';

export interface NotificationItem {
  uuid: string;
  title: string;
  message: string;
  type: string;
  url?: string | null;
  isRead: boolean;
  isPopup?: boolean;
  createdAt: string;
}

export function cleanNotificationText(text: string): string {
  if (!text) return '';
  return text
    .replace(
      /[\u2700-\u27BF]|[\uE000-\uF8FF]|\uD83C[\uDC00-\uDFFF]|\uD83D[\uDC00-\uDFFF]|[\u2011-\u26FF]|\uD83E[\uDD00-\uDFFF]/g,
      '',
    )
    .trim();
}

export function getNotificationTone(type: string): 'success' | 'warning' | 'error' | 'info' {
  const upper = (type || '').toUpperCase();
  if (
    upper.includes('COMPLETED') ||
    upper.includes('PAID') ||
    upper.includes('CONVERTED') ||
    upper.includes('APPROVED') ||
    upper.includes('SIGNED') ||
    upper.includes('VERIFIED')
  ) {
    return 'success';
  }
  if (
    upper.includes('OVERDUE') ||
    upper.includes('DECLINED') ||
    upper.includes('REJECTED') ||
    upper.includes('MISSING_PAYOUT')
  ) {
    return 'error';
  }
  if (upper.includes('DUE') || upper.includes('WITHDRAWN') || upper.includes('PENDING')) {
    return 'warning';
  }
  return 'info';
}

export function renderNotificationIcon(type: string, size = 16) {
  const upper = (type || '').toUpperCase();
  if (upper.includes('COMMISSION') || upper.includes('PAYOUT') || upper.includes('PAYMENT_COMPLETED') || upper.includes('PAID')) {
    return <Coins size={size} />;
  }
  if (upper.includes('SIGN') || upper.includes('OFFER')) {
    return <FileSignature size={size} />;
  }
  if (upper.includes('SUB_AGENT') || upper.includes('TEAM') || upper.includes('LEAD') || upper.includes('INQUIRY')) {
    return <Users size={size} />;
  }
  if (upper.includes('OVERDUE') || upper.includes('DECLINED') || upper.includes('REJECTED')) {
    return <AlertCircle size={size} />;
  }
  if (upper.includes('DUE')) {
    return <Calendar size={size} />;
  }
  if (upper.includes('APPROVED') || upper.includes('CONVERTED') || upper.includes('VERIFIED')) {
    return <CheckCircle2 size={size} />;
  }
  return <Sparkles size={size} />;
}

function getRelativeTime(dateStr: string): string {
  const diffMs = Date.now() - new Date(dateStr).getTime();
  const diffMins = Math.floor(diffMs / 60000);
  if (diffMins < 1) return 'Just now';
  if (diffMins < 60) return `${diffMins}m ago`;
  const diffHours = Math.floor(diffMins / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  return `${diffDays}d ago`;
}

export interface NotificationsMenuProps {
  notifications: NotificationItem[];
  unreadCount: number;
  onMarkRead: (uuid: string) => void;
  onMarkAllRead: () => void;
  onNavigate?: (url: string) => void;
  viewAllHref?: string;
  emptyText?: string;
  className?: string;
}

export function NotificationsMenu({
  notifications,
  unreadCount,
  onMarkRead,
  onMarkAllRead,
  onNavigate,
  viewAllHref = '/notifications',
  emptyText = 'All caught up!',
  className,
}: NotificationsMenuProps) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    if (isOpen) {
      document.addEventListener('mousedown', handleOutside);
    }
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [isOpen]);

  const handleItemClick = (notif: NotificationItem) => {
    if (!notif.isRead) onMarkRead(notif.uuid);
    setIsOpen(false);
    if (notif.url && onNavigate) {
      onNavigate(notif.url);
    }
  };

  return (
    <div className={cn('upward-notif', className)} ref={containerRef}>
      <button
        type="button"
        className={cn('upward-notif__bell-btn', isOpen && 'upward-notif__bell-btn--active')}
        onClick={() => setIsOpen((prev) => !prev)}
        title="Notifications"
        aria-label="Notifications"
      >
        <Bell size={19} />
        {unreadCount > 0 && (
          <span className="upward-notif__badge">{unreadCount > 9 ? '9+' : unreadCount}</span>
        )}
      </button>

      {isOpen && (
        <div className="upward-notif__dropdown">
          <div className="upward-notif__dropdown-header">
            <h3 className="upward-notif__dropdown-title">Notifications</h3>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={onMarkAllRead}
                className="upward-notif__mark-all"
              >
                <Check size={12} />
                Mark all read
              </button>
            )}
          </div>

          <div className="upward-notif__list">
            {notifications.length === 0 ? (
              <div className="upward-notif__empty">
                <Sparkles size={22} />
                <p>{emptyText}</p>
              </div>
            ) : (
              notifications.slice(0, 15).map((notif) => {
                const tone = getNotificationTone(notif.type);
                return (
                  <div
                    key={notif.uuid}
                    role="button"
                    tabIndex={0}
                    className={cn(
                      'upward-notif__item',
                      !notif.isRead && 'upward-notif__item--unread',
                    )}
                    onClick={() => handleItemClick(notif)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') handleItemClick(notif);
                    }}
                  >
                    <div className={cn('upward-notif__item-icon', `upward-notif__item-icon--${tone}`)}>
                      {renderNotificationIcon(notif.type, 16)}
                    </div>
                    <div className="upward-notif__item-content">
                      <p className="upward-notif__item-title">{cleanNotificationText(notif.title)}</p>
                      <p className="upward-notif__item-msg">{cleanNotificationText(notif.message)}</p>
                      <span className="upward-notif__item-time">{getRelativeTime(notif.createdAt)}</span>
                    </div>
                    {!notif.isRead && <div className="upward-notif__item-dot" />}
                  </div>
                );
              })
            )}
          </div>

          <div className="upward-notif__dropdown-footer">
            <button
              type="button"
              className="upward-notif__footer-link"
              onClick={() => {
                setIsOpen(false);
                onNavigate?.(viewAllHref);
              }}
            >
              View all notifications
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
