'use client';

import React, { useEffect, useState } from 'react';
import { Download, Smartphone, Share, PlusSquare, CheckCircle2, X } from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export function PWAInstallCard() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIos, setIsIos] = useState(false);
  const [showGuide, setShowGuide] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const standalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
    const ua = window.navigator.userAgent;
    const iosDevice = /iPad|iPhone|iPod/.test(ua);

    const initTimer = setTimeout(() => {
      setIsInstalled(standalone);
      setIsIos(iosDevice);
    }, 0);

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const onAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
      setShowGuide(false);
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onAppInstalled);

    return () => {
      clearTimeout(initTimer);
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onAppInstalled);
    };
  }, []);

  const handleInstall = async () => {
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === 'accepted') {
        setIsInstalled(true);
      }
      setDeferredPrompt(null);
      return;
    }
    setShowGuide((prev) => !prev);
  };

  return (
    <section className="bg-white rounded-2xl border border-[#E5EAF1] p-6 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h3 className="text-base font-semibold text-[#0F172A] flex items-center gap-2">
            <Smartphone className="w-4 h-4 text-[#0284C7]" />
            <span>Install CampusX App Shortcut</span>
          </h3>
          <p className="text-xs text-[#64748B] mt-1">
            Add CampusX to your phone home screen with the official CampusX app icon for fast access.
          </p>
        </div>

        {isInstalled ? (
          <span className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#ECFDF5] text-[#047857] border border-[#A7F3D0] text-xs font-semibold shrink-0 self-start sm:self-auto">
            <CheckCircle2 className="w-4 h-4" />
            <span>Installed</span>
          </span>
        ) : (
          <button
            type="button"
            onClick={handleInstall}
            className="h-10 px-4 rounded-xl bg-[#0F1F38] hover:bg-[#192F52] text-white font-semibold text-xs inline-flex items-center gap-2 transition-colors cursor-pointer shrink-0 self-start sm:self-auto"
          >
            <Download className="w-4 h-4" />
            <span>{deferredPrompt ? 'Install App' : 'Add to Home Screen'}</span>
          </button>
        )}
      </div>

      {showGuide && !isInstalled && (
        <div className="p-4 rounded-xl bg-[#F8FAFC] border border-[#DCE4EF] text-xs text-[#334155] space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-[#0F172A]">
              {isIos
                ? 'How to add CampusX on iPhone / iPad (Safari)'
                : 'How to add CampusX on Android (Chrome)'}
            </span>
            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="p-1 text-[#64748B] hover:text-[#0F172A] cursor-pointer"
              aria-label="Close install instructions"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          {isIos ? (
            <ol className="list-decimal ps-5 space-y-1.5 leading-relaxed">
              <li className="flex items-center gap-1.5 flex-wrap">
                <span>Tap the</span>
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-white border border-[#E2E8F0] font-semibold">
                  <Share className="w-3 h-3 text-[#0284C7]" /> Share
                </span>
                <span>button in Safari.</span>
              </li>
              <li className="flex items-center gap-1.5 flex-wrap">
                <span>Scroll and tap</span>
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-white border border-[#E2E8F0] font-semibold">
                  <PlusSquare className="w-3 h-3 text-[#0284C7]" /> Add to Home Screen
                </span>
                <span>then tap Add.</span>
              </li>
            </ol>
          ) : (
            <ol className="list-decimal ps-5 space-y-1.5 leading-relaxed">
              <li>Tap the browser menu icon (three dots) in the top-right corner of Chrome.</li>
              <li>
                Select <strong>Install app</strong> or <strong>Add to Home screen</strong>.
              </li>
              <li>Confirm to create the CampusX shortcut with the CampusX logo on your home screen.</li>
            </ol>
          )}
        </div>
      )}
    </section>
  );
}
