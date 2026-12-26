'use client';

import React, { useEffect, useState } from 'react';
import { useStore } from '@/lib/store';
import {
  Bell,
  LocateFixed,
  CheckCircle2,
  ExternalLink,
  Volume2,
  KeyRound,
  Eye,
  EyeOff,
  Loader2,
  AlertCircle,
  Check,
} from 'lucide-react';

export function SettingsView() {
  const {
    student,
    notificationPrefs,
    updateNotificationPrefs,
    requestNotificationPermission,
    sendTestNotification,
    locationPermissionStatus,
    requestLocationAccess,
    changeStudentPassword,
    t,
  } = useStore();

  const [inIframe, setInIframe] = useState(false);
  const [appUrl, setAppUrl] = useState('');

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [pwLoading, setPwLoading] = useState(false);
  const [pwError, setPwError] = useState<string | null>(null);
  const [pwSuccess, setPwSuccess] = useState<string | null>(null);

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

  const osGranted = notificationPrefs.permissionStatus === 'granted';
  const inAppActive = Boolean(notificationPrefs.inAppAlertsEnabled) || osGranted;

  const strengthChecks = [
    { label: 'At least 8 characters', ok: newPassword.length >= 8 },
    { label: 'One uppercase letter (A–Z)', ok: /[A-Z]/.test(newPassword) },
    { label: 'One lowercase letter (a–z)', ok: /[a-z]/.test(newPassword) },
    { label: 'One number (0–9)', ok: /[0-9]/.test(newPassword) },
  ];
  const allStrengthMet = strengthChecks.every((c) => c.ok);
  const passwordsMatch = newPassword.length > 0 && newPassword === confirmPassword;

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pwLoading) return;
    setPwError(null);
    setPwSuccess(null);

    if (!currentPassword) {
      setPwError('Please enter your current password.');
      return;
    }
    if (!allStrengthMet) {
      setPwError('New password must meet all strength requirements.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwError('New password and confirmation do not match.');
      return;
    }
    if (currentPassword === newPassword) {
      setPwError('New password must be different from your current password.');
      return;
    }

    setPwLoading(true);
    try {
      const res = await changeStudentPassword(currentPassword, newPassword, confirmPassword);
      if (!res.ok) {
        setPwError(res.error || 'Could not update your password. Please try again.');
      } else {
        setPwSuccess('Your password has been updated.');
        setCurrentPassword('');
        setNewPassword('');
        setConfirmPassword('');
      }
    } finally {
      setPwLoading(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <header>
        <h2 className="text-2xl font-bold text-[#0F172A] tracking-tight">{t.nav.settings}</h2>
      </header>

      {/* Change Password Card */}
      <section className="bg-white rounded-2xl border border-[#E5EAF1] p-6 space-y-5">
        <div className="flex items-center justify-between gap-3 pb-4 border-b border-[#EEF2F6]">
          <div>
            <h3 className="text-base font-semibold text-[#0F172A] flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-[#0284C7]" />
              <span>Change Password</span>
            </h3>
            <p className="text-xs text-[#64748B] mt-0.5">{student.email}</p>
          </div>
        </div>

        {pwError && (
          <div className="p-3.5 rounded-xl bg-[#FFF1F2] border border-[#FECDD3] text-[#BE123C] text-xs font-medium flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{pwError}</span>
          </div>
        )}

        {pwSuccess && (
          <div className="p-3.5 rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] text-[#047857] text-xs font-medium flex items-start gap-2.5">
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{pwSuccess}</span>
          </div>
        )}

        <form onSubmit={handlePasswordChange} className="space-y-4">
          <div>
            <label
              htmlFor="current-password"
              className="block text-xs font-medium text-[#334155] mb-1.5"
            >
              Current Password
            </label>
            <div className="relative">
              <input
                id="current-password"
                type={showCurrent ? 'text' : 'password'}
                required
                autoComplete="current-password"
                value={currentPassword}
                onChange={(e) => {
                  setCurrentPassword(e.target.value);
                  setPwError(null);
                }}
                placeholder="Enter your current password"
                className="w-full h-10 rounded-xl bg-[#F8FAFC] border border-[#DCE4EF] focus:bg-white focus:border-[#0284C7] focus:outline-none px-3.5 pe-11 text-sm text-[#0F172A] placeholder:text-[#94A3B8]"
              />
              <button
                type="button"
                onClick={() => setShowCurrent((s) => !s)}
                aria-label={showCurrent ? 'Hide current password' : 'Show current password'}
                className="absolute inset-y-0 end-0 px-3 flex items-center text-[#64748B] hover:text-[#0F172A] cursor-pointer"
              >
                {showCurrent ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="new-password"
                className="block text-xs font-medium text-[#334155] mb-1.5"
              >
                New Password
              </label>
              <div className="relative">
                <input
                  id="new-password"
                  type={showNew ? 'text' : 'password'}
                  required
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(e) => {
                    setNewPassword(e.target.value);
                    setPwError(null);
                  }}
                  placeholder="Create a strong password"
                  className="w-full h-10 rounded-xl bg-[#F8FAFC] border border-[#DCE4EF] focus:bg-white focus:border-[#0284C7] focus:outline-none px-3.5 pe-11 text-sm text-[#0F172A] placeholder:text-[#94A3B8]"
                />
                <button
                  type="button"
                  onClick={() => setShowNew((s) => !s)}
                  aria-label={showNew ? 'Hide new password' : 'Show new password'}
                  className="absolute inset-y-0 end-0 px-3 flex items-center text-[#64748B] hover:text-[#0F172A] cursor-pointer"
                >
                  {showNew ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div>
              <label
                htmlFor="confirm-new-password"
                className="block text-xs font-medium text-[#334155] mb-1.5"
              >
                Confirm New Password
              </label>
              <div className="relative">
                <input
                  id="confirm-new-password"
                  type={showConfirm ? 'text' : 'password'}
                  required
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => {
                    setConfirmPassword(e.target.value);
                    setPwError(null);
                  }}
                  placeholder="Re-enter your new password"
                  className="w-full h-10 rounded-xl bg-[#F8FAFC] border border-[#DCE4EF] focus:bg-white focus:border-[#0284C7] focus:outline-none px-3.5 pe-11 text-sm text-[#0F172A] placeholder:text-[#94A3B8]"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirm((s) => !s)}
                  aria-label={
                    showConfirm ? 'Hide confirmation password' : 'Show confirmation password'
                  }
                  className="absolute inset-y-0 end-0 px-3 flex items-center text-[#64748B] hover:text-[#0F172A] cursor-pointer"
                >
                  {showConfirm ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              {confirmPassword.length > 0 && !passwordsMatch && (
                <p className="text-[11px] text-[#BE123C] mt-1 font-medium">
                  Passwords do not match.
                </p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-1">
            {strengthChecks.map((rule) => (
              <div
                key={rule.label}
                className={`flex items-center gap-2 text-xs ${
                  rule.ok ? 'text-[#047857] font-medium' : 'text-[#64748B]'
                }`}
              >
                <Check className="w-3.5 h-3.5 shrink-0" />
                <span>{rule.label}</span>
              </div>
            ))}
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={pwLoading || !currentPassword || !allStrengthMet || !passwordsMatch}
              className="h-10 px-5 rounded-xl bg-[#0F1F38] hover:bg-[#192F52] disabled:opacity-45 disabled:cursor-not-allowed text-white font-semibold text-xs inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              {pwLoading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Updating...</span>
                </>
              ) : (
                <span>Update Password</span>
              )}
            </button>
          </div>
        </form>
      </section>

      {/* Location Access Card */}
      <section className="bg-white rounded-2xl border border-[#E5EAF1] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h3 className="text-base font-semibold text-[#0F172A] flex items-center gap-2">
            <LocateFixed className="w-4 h-4 text-[#0284C7]" />
            <span>Campus GPS Access</span>
          </h3>
          <p className="text-xs text-[#64748B] mt-1">
            Calculates live walking distance and shows your position on the campus map.
          </p>
        </div>

        {locationPermissionStatus === 'granted' ? (
          <span className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#ECFDF5] text-[#047857] border border-[#A7F3D0] text-xs font-semibold shrink-0 self-start sm:self-auto">
            <CheckCircle2 className="w-4 h-4" />
            <span>Active</span>
          </span>
        ) : (
          <button
            type="button"
            onClick={requestLocationAccess}
            className="h-10 px-4 rounded-xl bg-[#0F1F38] hover:bg-[#192F52] text-white font-semibold text-xs transition-colors cursor-pointer shrink-0 self-start sm:self-auto"
          >
            Allow Location
          </button>
        )}
      </section>

      {/* Notifications Card */}
      <section className="bg-white rounded-2xl border border-[#E5EAF1] p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-[#0F172A] flex items-center gap-2">
              <Bell className="w-4 h-4 text-[#0284C7]" />
              <span>Notifications</span>
            </h3>
            <p className="text-xs text-[#64748B] mt-0.5">
              Reminders for upcoming classes, quizzes, and deadlines.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {osGranted ? (
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#ECFDF5] text-[#047857] border border-[#A7F3D0] text-xs font-semibold">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Push Active</span>
              </span>
            ) : (
              <button
                type="button"
                onClick={requestNotificationPermission}
                className="h-9 px-3.5 rounded-xl bg-[#0F1F38] hover:bg-[#192F52] text-white font-semibold text-xs transition-colors cursor-pointer"
              >
                {inAppActive ? 'Enable Push' : 'Enable Alerts'}
              </button>
            )}

            <button
              type="button"
              onClick={sendTestNotification}
              className="h-9 px-3.5 rounded-xl bg-[#F4F6F9] hover:bg-[#E9EEF5] text-[#0F172A] font-medium text-xs inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Volume2 className="w-3.5 h-3.5 text-[#475569]" />
              <span>Test Alert</span>
            </button>
          </div>
        </div>

        {!osGranted && (inIframe || notificationPrefs.blockReason === 'iframe') && appUrl && (
          <div className="p-3.5 rounded-xl bg-[#F8FAFC] border border-[#E5EAF1] flex flex-wrap items-center justify-between gap-3 text-xs text-[#475569]">
            <span>In-app alerts are active. Open in a direct browser tab to enable OS popups.</span>
            <a
              href={appUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-semibold text-[#0284C7] hover:underline shrink-0"
            >
              <span>Open Full Tab</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        )}

        <div className="divide-y divide-[#EEF2F6] border-t border-[#EEF2F6]">
          <label className="py-3.5 flex items-center justify-between gap-4 cursor-pointer">
            <div>
              <div className="text-sm font-medium text-[#0F172A]">Walking Time Warnings</div>
              <div className="text-xs text-[#64748B] mt-0.5">
                Alert 15 minutes before class with arrival status.
              </div>
            </div>
            <input
              type="checkbox"
              checked={notificationPrefs.walkingWarnings}
              onChange={(e) => updateNotificationPrefs({ walkingWarnings: e.target.checked })}
              className="w-4 h-4 accent-[#0F1F38] rounded cursor-pointer shrink-0"
            />
          </label>

          <label className="py-3.5 flex items-center justify-between gap-4 cursor-pointer">
            <div>
              <div className="text-sm font-medium text-[#0F172A]">Exam &amp; Quiz Deadlines</div>
              <div className="text-xs text-[#64748B] mt-0.5">
                Reminders 48 hours and 2 hours before deadlines.
              </div>
            </div>
            <input
              type="checkbox"
              checked={notificationPrefs.examDeadlines}
              onChange={(e) => updateNotificationPrefs({ examDeadlines: e.target.checked })}
              className="w-4 h-4 accent-[#0F1F38] rounded cursor-pointer shrink-0"
            />
          </label>
        </div>
      </section>
    </div>
  );
}
