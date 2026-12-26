'use client';

import React, { useEffect, useState } from 'react';
import { useStore } from '@/lib/store';
import { NotificationItem } from '@/types/campusx';
import {
  X,
  Bell,
  CheckCheck,
  Calendar,
  Compass,
  Users,
  Sparkles,
  Volume2,
  ExternalLink,
} from 'lucide-react';

export function NotificationDrawer() {
  const {
    isNotificationDrawerOpen,
    setIsNotificationDrawerOpen,
    notifications,
    markNotificationRead,
    markAllNotificationsRead,
    setActiveView,
    notificationPrefs,
    requestNotificationPermission,
    sendTestNotification,
    t,
  } = useStore();

  const [inIframe, setInIframe] = useState(false);
  const [appUrl, setAppUrl] = useState('');

  useEffect(() => {
    const syncEnv = () => {
      try {
        setInIframe(window.self !== window.top);
      } catch {
        setInIframe(true);
      }
      setAppUrl(window.location.href);
    };
    const t0 = setTimeout(syncEnv, 0);
    return () => clearTimeout(t0);
  }, []);

  if (!isNotificationDrawerOpen) return null;

  const getCategoryIcon = (category: string) => {
    switch (category) {
      case 'campus':
        return <Compass className="w-4 h-4 text-[#0284C7]" />;
      case 'community':
        return <Users className="w-4 h-4 text-[#047857]" />;
      case 'system':
        return <Sparkles className="w-4 h-4 text-[#0284C7]" />;
      case 'academic':
      default:
        return <Calendar className="w-4 h-4 text-[#0284C7]" />;
    }
  };

  const osGranted = notificationPrefs.permissionStatus === 'granted';

  return (
    <div
      onClick={() => setIsNotificationDrawerOpen(false)}
      className="fixed inset-0 z-50 overflow-hidden bg-[#0F172A]/40 backdrop-blur-xs flex justify-end"
    >
      <div
        className="w-full max-w-md h-full bg-white border-l border-[#E5EAF1] shadow-xl flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-[#EEF2F6] flex items-center justify-between bg-white">
          <div className="flex items-center gap-2">
            <Bell className="w-4 h-4 text-[#0284C7]" />
            <h3 className="font-semibold text-sm text-[#0F172A]">{t.nav.notifications}</h3>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              onClick={sendTestNotification}
              className="text-xs text-[#334155] hover:bg-[#EEF3F9] flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#DCE4EF] bg-white font-medium transition-colors cursor-pointer"
            >
              <Volume2 className="w-3.5 h-3.5" />
              <span>Test</span>
            </button>
            <button
              onClick={markAllNotificationsRead}
              className="text-xs text-[#475569] hover:text-[#0F172A] flex items-center gap-1 px-2 py-1.5 rounded-lg hover:bg-[#EEF3F9] transition-colors cursor-pointer"
            >
              <CheckCheck className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Mark all read</span>
            </button>
            <button
              onClick={() => setIsNotificationDrawerOpen(false)}
              className="p-1.5 rounded-lg hover:bg-[#EEF3F9] text-[#64748B] hover:text-[#0F172A] cursor-pointer"
              aria-label="Close notifications"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {!osGranted && (
          <div className="px-5 py-3 bg-[#EEF3F9]/80 border-b border-[#E2E8F0] flex items-center justify-between gap-2 text-xs">
            <span className="text-[#475569]">
              {inIframe
                ? 'In-app alerts are active. Open in a direct tab for OS popups.'
                : 'Enable push alerts for lectures & deadlines'}
            </span>
            {inIframe && appUrl ? (
              <a
                href={appUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="px-2.5 py-1.5 rounded-lg bg-[#0284C7] hover:bg-[#0369A1] text-white font-medium shrink-0 inline-flex items-center gap-1 text-[11px]"
              >
                <ExternalLink className="w-3 h-3" />
                <span>Full Tab</span>
              </a>
            ) : (
              <button
                onClick={requestNotificationPermission}
                className="px-3 py-1.5 rounded-lg bg-[#0284C7] hover:bg-[#0369A1] text-white font-medium shrink-0 cursor-pointer text-[11px]"
              >
                Enable
              </button>
            )}
          </div>
        )}

        <div className="flex-1 overflow-y-auto divide-y divide-[#E2E8F0]">
          {notifications.length === 0 ? (
            <div className="text-center py-14 text-[#64748B] text-xs">
              No notifications at this time
            </div>
          ) : (
            notifications.map((n: NotificationItem) => (
              <div
                key={n.id}
                onClick={() => {
                  markNotificationRead(n.id);
                  if (n.id.startsWith('mh_appt_')) {
                    setIsNotificationDrawerOpen(false);
                    setActiveView('mental-health');
                  }
                }}
                className={`px-5 py-4 transition-colors cursor-pointer ${
                  n.isRead
                    ? 'hover:bg-[#F8FAFC] text-[#475569]'
                    : 'bg-[#F0F9FF]/60 text-[#0F172A]'
                }`}
              >
                <div className="flex items-start gap-3">
                  <div className="mt-0.5 shrink-0">{getCategoryIcon(n.category)}</div>
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="text-xs font-semibold text-[#0F172A] leading-snug break-words">
                        {n.title}
                      </div>
                      <span className="text-[11px] text-[#64748B] shrink-0 tabular-nums">
                        {n.dateSent}
                      </span>
                    </div>
                    <div className="text-xs text-[#475569] mt-1 leading-relaxed break-words">
                      {n.message}
                    </div>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        <div className="px-5 py-3 border-t border-[#EEF2F6] bg-white text-[11px] text-center text-[#64748B]">
          CampusX Notification Center
        </div>
      </div>
    </div>
  );
}
