'use client';

import React, { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useStore, ActiveView } from '@/lib/store';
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
  AlertTriangle,
  ShieldAlert,
  Trash2,
} from 'lucide-react';

export function NotificationDrawer() {
  const {
    isNotificationDrawerOpen,
    setIsNotificationDrawerOpen,
    notifications,
    markNotificationRead,
    markAllNotificationsRead,
    clearNotifications,
    setActiveView,
    notificationPrefs,
    requestNotificationPermission,
    sendTestNotification,
    t,
  } = useStore();

  const router = useRouter();
  const pathname = usePathname();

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

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  const getCategoryIcon = (n: NotificationItem) => {
    if (n.severity === 'error') {
      return <ShieldAlert className="w-4 h-4 text-[#BE123C]" />;
    }
    if (n.severity === 'warning') {
      return <AlertTriangle className="w-4 h-4 text-[#B45309]" />;
    }
    switch (n.category) {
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

  const resolveTargetView = (n: NotificationItem): ActiveView | null => {
    if (n.targetView) return n.targetView;
    if (n.id.startsWith('mh_appt_')) return 'mental-health';
    if (n.category === 'campus') return 'campus-mode';
    if (n.category === 'community') return 'community';
    if (n.category === 'academic') return 'schedule';
    return null;
  };

  const handleNotificationClick = (n: NotificationItem) => {
    markNotificationRead(n.id);
    const target = resolveTargetView(n);
    if (target) {
      setIsNotificationDrawerOpen(false);
      setActiveView(target);
      if (pathname !== '/') {
        router.push('/');
      }
    }
  };

  const osGranted = notificationPrefs.permissionStatus === 'granted';

  return (
    <div
      onClick={() => setIsNotificationDrawerOpen(false)}
      className="fixed inset-0 z-[70] overflow-hidden bg-[#0F172A]/40 backdrop-blur-xs flex justify-end"
    >
      <div
        className="w-full max-w-md h-full bg-white border-l border-[#E5EAF1] shadow-xl flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-[#EEF2F6] flex items-center justify-between bg-white">
          <div className="flex items-center gap-2">
            <Bell className="w-4 h-4 text-[#0284C7]" />
            <h3 className="font-semibold text-sm text-[#0F172A]">{t.nav.notifications}</h3>
            {unreadCount > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-[#0284C7] text-white text-[10px] font-semibold tabular-nums">
                {unreadCount}
              </span>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={sendTestNotification}
              className="text-xs text-[#334155] hover:bg-[#EEF3F9] flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#DCE4EF] bg-white font-medium transition-colors cursor-pointer"
            >
              <Volume2 className="w-3.5 h-3.5" />
              <span>Test</span>
            </button>
            <button
              type="button"
              onClick={markAllNotificationsRead}
              className="text-xs text-[#475569] hover:text-[#0F172A] flex items-center gap-1 px-2 py-1.5 rounded-lg hover:bg-[#EEF3F9] transition-colors cursor-pointer"
              title="Mark all as read"
            >
              <CheckCheck className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Mark read</span>
            </button>
            {notifications.length > 0 && (
              <button
                type="button"
                onClick={clearNotifications}
                className="p-1.5 rounded-lg hover:bg-[#FFF1F2] text-[#64748B] hover:text-[#BE123C] cursor-pointer"
                title="Clear all notifications"
                aria-label="Clear all notifications"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="button"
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
                ? 'In-app alerts are active across all sections. Open in a direct tab for OS popups.'
                : 'Enable push alerts for lectures, deadlines & campus updates'}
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
                type="button"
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
                onClick={() => handleNotificationClick(n)}
                className={`px-5 py-4 transition-colors cursor-pointer ${
                  n.severity === 'error'
                    ? n.isRead
                      ? 'bg-[#FFF1F2]/30 hover:bg-[#FFF1F2]/60 text-[#475569]'
                      : 'bg-[#FFF1F2] text-[#881337]'
                    : n.severity === 'warning'
                    ? n.isRead
                      ? 'bg-[#FFFBEB]/40 hover:bg-[#FFFBEB]/70 text-[#475569]'
                      : 'bg-[#FFFBEB] text-[#78350F]'
                    : n.isRead
                    ? 'hover:bg-[#F8FAFC] text-[#475569]'
                    : 'bg-[#F0F9FF]/70 text-[#0F172A]'
                }`}
              >
                <div className="flex items-start gap-3">
                  <div className="mt-0.5 shrink-0">{getCategoryIcon(n)}</div>
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="text-xs font-semibold text-[#0F172A] leading-snug break-words flex items-center gap-1.5">
                        {!n.isRead && (
                          <span className="w-1.5 h-1.5 rounded-full bg-[#0284C7] shrink-0" />
                        )}
                        <span>{n.title}</span>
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
          CampusX Notification Center · Live Across All Pages
        </div>
      </div>
    </div>
  );
}
