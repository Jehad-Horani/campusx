'use client';

import React from 'react';
import { useStore } from '@/lib/store';
import { WifiOff } from 'lucide-react';

export function OfflineBanner() {
  const { isOffline, lastSyncTime } = useStore();
  if (!isOffline) return null;

  return (
    <div className="w-full bg-[#FFFBEB] border-b border-[#FDE68A] px-4 py-2 text-xs text-[#B45309] font-medium flex items-center justify-center gap-2">
      <WifiOff className="w-3.5 h-3.5 shrink-0" />
      <span>
        Offline Mode — displaying cached ASU schedule & courses (Last synced: {lastSyncTime})
      </span>
    </div>
  );
}
