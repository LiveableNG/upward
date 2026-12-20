'use client';

import React, { useState } from 'react';
import { ArrowRight, Bell, ChevronRight, X } from 'lucide-react';
import { cn } from '../../lib/utils';
import {
  cleanNotificationText,
  getNotificationTone,
  NotificationItem,
  renderNotificationIcon,
} from './NotificationsMenu';

export interface NotificationPopupProps {
  popups: NotificationItem[];
  onMarkRead: (uuid: string) => void;
  onMarkAllRead: () => void;
  onNavigate?: (url: string) => void;
  defaultUrl?: string;
}

export function NotificationPopup({
  popups,
  onMarkRead,
  onMarkAllRead,
  onNavigate,
  defaultUrl = '/notifications',
}: NotificationPopupProps) {
  const [dismissedUuids, setDismissedUuids] = useState<Set<string>>(new Set());
  const [dismissedAll, setDismissedAll] = useState(false);

  const visiblePopups = dismissedAll
    ? []
    : popups.filter((p) => !dismissedUuids.has(p.uuid));

  if (visiblePopups.length === 0) return null;

  const dismissOne = (uuid: string) => {
    setDismissedUuids((prev) => new Set(prev).add(uuid));
    onMarkRead(uuid);
  };

  const openOne = (popup: NotificationItem) => {
    dismissOne(popup.uuid);
    onNavigate?.(popup.url || defaultUrl);
  };

  const handleDismissAll = () => {
    setDismissedAll(true);
    onMarkAllRead();
  };

  if (visiblePopups.length > 1) {
    return (
      <div className="upward-notif-popup__overlay" onClick={handleDismissAll}>
        <div
          className="upward-notif-popup__card upward-notif-popup__card--multiple"
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            className="upward-notif-popup__close"
            onClick={handleDismissAll}
            title="Dismiss All"
          >
            <X size={16} />
          </button>

          <div className="upward-notif-popup__badge">
            <Bell size={28} />
          </div>

          <h2 className="upward-notif-popup__title">New Activity & Updates</h2>
          <p className="upward-notif-popup__message">
            You have {visiblePopups.length} important updates waiting for your review.
          </p>

          <div className="upward-notif-popup__list">
            {visiblePopups.map((popup) => {
              const tone = getNotificationTone(popup.type);
              return (
                <div key={popup.uuid} className="upward-notif-popup__item">
                  <div className={cn('upward-notif__item-icon', `upward-notif__item-icon--${tone}`)}>
                    {renderNotificationIcon(popup.type, 16)}
                  </div>
                  <div className="upward-notif-popup__item-details">
                    <h4 className="upward-notif-popup__item-title">
                      {cleanNotificationText(popup.title)}
                    </h4>
                    <p className="upward-notif-popup__item-msg">
                      {cleanNotificationText(popup.message)}
                    </p>
                  </div>
                  <button
                    type="button"
                    className="upward-notif-popup__item-btn"
                    onClick={() => openOne(popup)}
                    title="View Details"
                  >
                    <ChevronRight size={16} />
                  </button>
                </div>
              );
            })}
          </div>

          <div className="upward-notif-popup__actions">
            <button type="button" className="btn btn--secondary" onClick={handleDismissAll}>
              Dismiss All
            </button>
          </div>
        </div>
      </div>
    );
  }

  const single = visiblePopups[0]!;
  const tone = getNotificationTone(single.type);

  return (
    <div className="upward-notif-popup__overlay" onClick={() => dismissOne(single.uuid)}>
      <div className="upward-notif-popup__card" onClick={(e) => e.stopPropagation()}>
        <button
          type="button"
          className="upward-notif-popup__close"
          onClick={() => dismissOne(single.uuid)}
          title="Dismiss"
        >
          <X size={16} />
        </button>

        <div className={cn('upward-notif-popup__badge', `upward-notif-popup__badge--${tone}`)}>
          {renderNotificationIcon(single.type, 26)}
        </div>

        <h2 className="upward-notif-popup__title">{cleanNotificationText(single.title)}</h2>
        <p className="upward-notif-popup__message">{cleanNotificationText(single.message)}</p>

        <div className="upward-notif-popup__actions">
          <button
            type="button"
            className="btn btn--secondary"
            onClick={() => dismissOne(single.uuid)}
          >
            Dismiss
          </button>
          <button
            type="button"
            className="btn btn--primary"
            onClick={() => openOne(single)}
          >
            <span>View Details</span>
            <ArrowRight size={15} />
          </button>
        </div>
      </div>
    </div>
  );
}
