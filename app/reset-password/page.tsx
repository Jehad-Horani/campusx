'use client';

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useSearchParams } from 'next/navigation';
import {
  Lock,
  CheckCircle2,
  AlertCircle,
  Loader2,
  ArrowLeft,
  ShieldCheck,
  Eye,
  EyeOff,
} from 'lucide-react';

function ResetPasswordContent() {
  const searchParams = useSearchParams();
  const token = searchParams.get('token')?.trim() || '';

  const [checking, setChecking] = useState(true);
  const [tokenValid, setTokenValid] = useState(false);
  const [tokenError, setTokenError] = useState<string | null>(null);

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function verifyToken() {
      if (!token) {
        setTokenValid(false);
        setTokenError(
          'No password reset token was found. Please verify your student details on the sign-in page.'
        );
        setChecking(false);
        return;
      }
      setChecking(true);
      try {
        const res = await fetch(
          `/api/auth/student/reset-password?token=${encodeURIComponent(token)}`,
          { cache: 'no-store' }
        );
        const data = await res.json();
        if (!active) return;
        if (res.ok && data.valid) {
          setTokenValid(true);
          setTokenError(null);
        } else {
          setTokenValid(false);
          setTokenError(data.error || 'This password reset session is invalid or has expired.');
        }
      } catch {
        if (active) {
          setTokenValid(false);
          setTokenError('Unable to verify your reset session right now. Please try again.');
        }
      } finally {
        if (active) setChecking(false);
      }
    }
    void verifyToken();
    return () => {
      active = false;
    };
  }, [token]);

  const rules = [
    { label: 'At least 8 characters', ok: newPassword.length >= 8 },
    { label: 'One uppercase letter (A–Z)', ok: /[A-Z]/.test(newPassword) },
    { label: 'One lowercase letter (a–z)', ok: /[a-z]/.test(newPassword) },
    { label: 'One number (0–9)', ok: /\d/.test(newPassword) },
    { label: 'Passwords match', ok: newPassword.length > 0 && newPassword === confirmPassword },
  ];

  const allRulesMet = rules.every((r) => r.ok);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting || !allRulesMet) return;
    setSubmitError(null);
    setIsSubmitting(true);
    try {
      const res = await fetch('/api/auth/student/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token,
          newPassword,
          confirmPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setSubmitError(data.error || 'Could not reset your password.');
        if (data.reason === 'expired' || data.reason === 'used' || data.reason === 'invalid') {
          setTokenValid(false);
          setTokenError(data.error);
        }
        return;
      }
      setSuccessMsg(
        data.message ||
          'Your password has been updated securely. You can now sign in with your new password.'
      );
    } catch {
      setSubmitError('Network error while updating your password. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F9FC] text-[#0F172A] flex flex-col justify-between p-4 sm:p-8">
      <header className="max-w-5xl w-full mx-auto flex items-center justify-between py-2 border-b border-[#E2E8F0] pb-4">
        <Link href="/" className="flex items-center gap-2.5 group">
          <div className="w-9 h-9 rounded-xl overflow-hidden ring-1 ring-[#0F172A]/10 shadow-xs shrink-0">
            <Image
              src="/assets/aistudio/CampusX_Logo_8K_7deff48f.png"
              alt="CampusX Logo"
              width={72}
              height={72}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
              priority
            />
          </div>
          <span className="text-sm font-bold text-[#0F172A] tracking-tight">CampusX</span>
          <span className="text-xs font-semibold text-[#64748B]">· ASU</span>
        </Link>

        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#475569] hover:text-[#0F172A] transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Sign In</span>
        </Link>
      </header>

      <main className="w-full max-w-md mx-auto my-10">
        <div className="space-y-6">
          {checking ? (
            <div className="py-12 flex flex-col items-center gap-3 text-[#475569]">
              <Loader2 className="w-6 h-6 animate-spin text-[#0284C7]" />
              <p className="text-sm font-medium">Verifying your reset session...</p>
            </div>
          ) : successMsg ? (
            <div className="space-y-5 py-4 border-l-2 border-[#047857] pl-5">
              <div className="inline-flex items-center gap-2 text-[#047857] text-xs font-semibold uppercase tracking-wider">
                <CheckCircle2 className="w-4 h-4" />
                <span>Password Updated</span>
              </div>
              <div className="space-y-2">
                <h1 className="text-2xl font-bold text-[#0F172A] tracking-tight">
                  You&apos;re all set
                </h1>
                <p className="text-sm text-[#475569] leading-relaxed">{successMsg}</p>
              </div>
              <Link
                href="/"
                className="w-full h-11 rounded-xl bg-[#0D1628] hover:bg-[#16233E] text-white font-semibold text-sm flex items-center justify-center transition-colors"
              >
                Return to Student Sign In
              </Link>
            </div>
          ) : !tokenValid ? (
            <div className="space-y-5 py-4 border-l-2 border-[#BE123C] pl-5">
              <div className="inline-flex items-center gap-2 text-[#BE123C] text-xs font-semibold uppercase tracking-wider">
                <AlertCircle className="w-4 h-4" />
                <span>Session Unavailable</span>
              </div>
              <div className="space-y-2">
                <h1 className="text-2xl font-bold text-[#0F172A] tracking-tight">
                  Reset Session Expired
                </h1>
                <p className="text-sm text-[#475569] leading-relaxed">
                  {tokenError || 'This password reset session is invalid or has expired.'}
                </p>
              </div>
              <Link
                href="/"
                className="w-full h-11 rounded-xl bg-[#0D1628] hover:bg-[#16233E] text-white font-semibold text-sm flex items-center justify-center transition-colors"
              >
                Return to Sign In
              </Link>
            </div>
          ) : (
            <>
              <div className="space-y-1.5 border-l-2 border-[#0284C7] pl-4">
                <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0284C7] uppercase tracking-wider">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Account Security</span>
                </div>
                <h1 className="text-2xl sm:text-3xl font-bold text-[#0F172A] tracking-tight">
                  Choose a New Password
                </h1>
                <p className="text-xs sm:text-sm text-[#475569] leading-relaxed">
                  Create a strong new password for your CampusX student account.
                </p>
              </div>

              {submitError && (
                <div className="p-3.5 rounded-xl bg-[#FFF1F2] border border-[#FECDD3] text-[#BE123C] text-xs flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{submitError}</span>
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label className="text-xs font-semibold text-[#334155] block mb-1.5">
                    New Password
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-[#64748B] absolute top-3.5 left-3.5" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="Enter strong password"
                      className="w-full h-11 rounded-xl bg-white border border-[#DCE4EF] text-sm text-[#0F172A] placeholder-[#94A3B8] focus:outline-none focus:border-[#0284C7] focus:ring-2 focus:ring-[#0284C7]/15 pl-10 pr-10"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((s) => !s)}
                      className="absolute top-3 right-3 text-[#64748B] hover:text-[#0F172A] p-0.5 cursor-pointer"
                      aria-label="Toggle password visibility"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="text-xs font-semibold text-[#334155] block mb-1.5">
                    Confirm New Password
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-[#64748B] absolute top-3.5 left-3.5" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter new password"
                      className="w-full h-11 rounded-xl bg-white border border-[#DCE4EF] text-sm text-[#0F172A] placeholder-[#94A3B8] focus:outline-none focus:border-[#0284C7] focus:ring-2 focus:ring-[#0284C7]/15 pl-10 pr-3"
                    />
                  </div>
                </div>

                <div className="pt-3 border-t border-[#E2E8F0] space-y-2">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                    Password requirements
                  </div>
                  <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    {rules.map((r) => (
                      <li
                        key={r.label}
                        className={`text-xs flex items-center gap-2 ${
                          r.ok ? 'text-[#047857] font-medium' : 'text-[#64748B]'
                        }`}
                      >
                        <CheckCircle2
                          className={`w-3.5 h-3.5 shrink-0 ${
                            r.ok ? 'text-[#047857]' : 'text-[#CBD5E1]'
                          }`}
                        />
                        <span>{r.label}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <button
                  type="submit"
                  disabled={!allRulesMet || isSubmitting}
                  className="w-full h-11 rounded-xl bg-[#0D1628] hover:bg-[#16233E] disabled:opacity-45 disabled:cursor-not-allowed text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Updating Password...</span>
                    </>
                  ) : (
                    <span>Reset Password</span>
                  )}
                </button>
              </form>
            </>
          )}
        </div>
      </main>

      <footer className="max-w-5xl w-full mx-auto text-center text-xs text-[#64748B] py-2 border-t border-[#E2E8F0] pt-4">
        Applied Science Private University · CampusX Account Security
      </footer>
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#F7F9FC] flex items-center justify-center text-[#0284C7]">
          <Loader2 className="w-6 h-6 animate-spin" />
        </div>
      }
    >
      <ResetPasswordContent />
    </Suspense>
  );
}
