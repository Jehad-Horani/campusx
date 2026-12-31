'use client';

import React, { useRef, useState } from 'react';
import Image from 'next/image';
import { useStore } from '@/lib/store';
import { ASU_BUILDINGS } from '@/lib/asu-campus';
import {
  LogIn,
  UserPlus,
  Mail,
  Lock,
  User,
  Phone,
  GraduationCap,
  Building2,
  Hash,
  AlertCircle,
  CheckCircle2,
  Loader2,
  ArrowLeft,
  Compass,
  Calendar,
  HeartHandshake,
  Eye,
  EyeOff,
  ShieldCheck,
  ShieldAlert,
  IdCard,
  Upload,
} from 'lucide-react';

type AuthMode = 'login' | 'signup' | 'forgot';

export function StudentAuthView() {
  const { loginStudent, registerStudent, requestPasswordReset, pushNotification, showToast } =
    useStore();

  const [mode, setMode] = useState<AuthMode>('login');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);

  // Login state
  const [identifier, setIdentifier] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  // Email-free direct password reset state (2-step: verify account -> set new password)
  const [resetUniversityId, setResetUniversityId] = useState('');
  const [resetEmail, setResetEmail] = useState('');
  const [resetPhone, setResetPhone] = useState('');
  const [verifiedResetToken, setVerifiedResetToken] = useState<string | null>(null);
  const [resetNewPassword, setResetNewPassword] = useState('');
  const [resetConfirmPassword, setResetConfirmPassword] = useState('');

  // Sign up state
  const academicFaculties = ASU_BUILDINGS.filter((b) => b.category === 'academic');
  const [fullName, setFullName] = useState('');
  const [universityId, setUniversityId] = useState('');
  const [email, setEmail] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [faculty, setFaculty] = useState(
    academicFaculties[0]?.nameEn || 'Faculty of Information Technology'
  );
  const [major, setMajor] = useState('');
  const [academicYear, setAcademicYear] = useState(1);
  const [signupPassword, setSignupPassword] = useState('');

  // University ID Card OCR state
  const idCardInputRef = useRef<HTMLInputElement | null>(null);
  const [isScanningId, setIsScanningId] = useState(false);
  const [idCardPreview, setIdCardPreview] = useState<string | null>(null);
  const [idScanSuccess, setIdScanSuccess] = useState<string | null>(null);
  const [idInappropriateWarning, setIdInappropriateWarning] = useState<string | null>(null);

  const handleUniversityIdUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setErrorMsg('Please select a valid image file (JPG, PNG, or WEBP) of your university ID card.');
      return;
    }

    setErrorMsg(null);
    setIdScanSuccess(null);
    setIdInappropriateWarning(null);
    setIsScanningId(true);

    try {
      const compressed = await new Promise<{ dataUrl: string; mimeType: string }>((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error('Could not read ID image.'));
        reader.onload = () => {
          const img = new window.Image();
          img.onerror = () =>
            resolve({ dataUrl: String(reader.result), mimeType: file.type || 'image/jpeg' });
          img.onload = () => {
            const MAX_DIM = 1400;
            let { width, height } = img;
            if (width > MAX_DIM || height > MAX_DIM) {
              const ratio = Math.min(MAX_DIM / width, MAX_DIM / height);
              width = Math.round(width * ratio);
              height = Math.round(height * ratio);
            }
            const canvas = document.createElement('canvas');
            canvas.width = width;
            canvas.height = height;
            const ctx = canvas.getContext('2d');
            if (!ctx) {
              resolve({ dataUrl: String(reader.result), mimeType: file.type || 'image/jpeg' });
              return;
            }
            ctx.drawImage(img, 0, 0, width, height);
            resolve({ dataUrl: canvas.toDataURL('image/jpeg', 0.88), mimeType: 'image/jpeg' });
          };
          img.src = String(reader.result);
        };
        reader.readAsDataURL(file);
      });

      setIdCardPreview(compressed.dataUrl);

      const res = await fetch('/api/ai/parse-student-id', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: compressed.dataUrl,
          mimeType: compressed.mimeType,
        }),
      });
      const data = await res.json().catch(() => ({}));

      if (data?.inappropriateContent) {
        setIdCardPreview(null);
        const warnText = `${data.errorAr || ''} ${data.error || ''}`.trim();
        setIdInappropriateWarning(warnText);
        pushNotification({
          title: 'تنبيه محتوى غير لائق / Inappropriate Image Warning',
          message:
            data.errorAr ||
            data.error ||
            'The uploaded image was blocked due to inappropriate content.',
          category: 'system',
          severity: 'error',
        });
        return;
      }

      if (!res.ok) {
        const msg = data?.error || 'Could not read university ID card. Please fill fields manually.';
        setErrorMsg(msg);
        showToast(msg, 'warning');
        return;
      }

      const extracted = data?.extracted || {};
      const filledFields: string[] = [];
      if (extracted.fullName) {
        setFullName(extracted.fullName);
        filledFields.push('Full Name');
      }
      if (extracted.universityId) {
        setUniversityId(extracted.universityId);
        filledFields.push('University ID');
      }
      if (extracted.email) {
        setEmail(extracted.email);
        filledFields.push('Email');
      }
      if (extracted.faculty && academicFaculties.some((b) => b.nameEn === extracted.faculty)) {
        setFaculty(extracted.faculty);
        filledFields.push('Faculty');
      }
      if (extracted.major) {
        setMajor(extracted.major);
        filledFields.push('Major');
      }
      if (typeof extracted.academicYear === 'number' && extracted.academicYear >= 1 && extracted.academicYear <= 6) {
        setAcademicYear(extracted.academicYear);
        filledFields.push(
          extracted.registrationDate
            ? `Academic Year (Year ${extracted.academicYear} from ${extracted.registrationDate})`
            : `Academic Year (Year ${extracted.academicYear})`
        );
      }

      if (filledFields.length > 0) {
        const msg = `Auto-filled from your University ID: ${filledFields.join(', ')}. Please review and set your password.`;
        setIdScanSuccess(msg);
        showToast('University ID scanned and form fields auto-filled!', 'success');
      } else {
        setErrorMsg(
          'Could not detect clear student information on this photo. Please try a clearer photo of your University ID or enter details manually.'
        );
      }
    } catch {
      setErrorMsg('Failed to scan the university ID card. Please try again or fill manually.');
    } finally {
      setIsScanningId(false);
      if (idCardInputRef.current) idCardInputRef.current.value = '';
    }
  };

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setErrorMsg(null);
    setSuccessMsg(null);
    if (next !== 'forgot') {
      setVerifiedResetToken(null);
      setResetNewPassword('');
      setResetConfirmPassword('');
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    setIsSubmitting(true);
    try {
      const res = await loginStudent(identifier, loginPassword);
      if (!res.ok) {
        setErrorMsg(res.error || 'Invalid credentials.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleVerifyIdentity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    setIsSubmitting(true);
    try {
      const res = await requestPasswordReset({
        universityId: resetUniversityId,
        email: resetEmail,
        phoneNumber: resetPhone,
      });
      if (!res.ok || !res.resetToken) {
        setErrorMsg(
          res.error || 'Could not verify your account details. Please check your information.'
        );
      } else {
        setVerifiedResetToken(res.resetToken);
        setSuccessMsg('Account verified. Set your new password below.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const resetPasswordRules = [
    { label: '8+ characters', ok: resetNewPassword.length >= 8 },
    { label: 'Uppercase letter', ok: /[A-Z]/.test(resetNewPassword) },
    { label: 'Lowercase letter', ok: /[a-z]/.test(resetNewPassword) },
    { label: 'Number', ok: /\d/.test(resetNewPassword) },
    {
      label: 'Passwords match',
      ok: resetNewPassword.length > 0 && resetNewPassword === resetConfirmPassword,
    },
  ];

  const handleCompleteDirectReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting || !verifiedResetToken) return;
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!resetPasswordRules.every((r) => r.ok)) {
      setErrorMsg('Please satisfy all password requirements and ensure both passwords match.');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await fetch('/api/auth/student/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token: verifiedResetToken,
          newPassword: resetNewPassword,
          confirmPassword: resetConfirmPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Could not update your password. Please verify again.');
        if (data.reason === 'expired' || data.reason === 'used' || data.reason === 'invalid') {
          setVerifiedResetToken(null);
        }
        return;
      }

      setVerifiedResetToken(null);
      setResetNewPassword('');
      setResetConfirmPassword('');
      setResetUniversityId('');
      setResetEmail('');
      setResetPhone('');
      setMode('login');
      setSuccessMsg('Your password has been updated. You can now sign in with your new password.');
    } catch {
      setErrorMsg('Network error while updating password. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const signupRules = [
    { label: '8+ characters', ok: signupPassword.length >= 8 },
    { label: 'Uppercase letter', ok: /[A-Z]/.test(signupPassword) },
    { label: 'Lowercase letter', ok: /[a-z]/.test(signupPassword) },
    { label: 'Number', ok: /\d/.test(signupPassword) },
  ];

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    if (!signupRules.every((r) => r.ok)) {
      setErrorMsg(
        'Please choose a password with at least 8 characters, uppercase, lowercase, and a number.'
      );
      return;
    }
    setIsSubmitting(true);
    try {
      const res = await registerStudent({
        fullName,
        universityId,
        email,
        phoneNumber,
        faculty,
        major,
        academicYear,
        password: signupPassword,
      });
      if (!res.ok) {
        setErrorMsg(res.error || 'Registration failed.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const inputClass =
    'w-full h-12 sm:h-11 rounded-xl bg-white border border-[#DCE4EF] text-[15px] sm:text-sm text-[#0F172A] placeholder-[#94A3B8] focus:outline-none focus:border-[#0284C7] focus:ring-2 focus:ring-[#0284C7]/15 transition-colors';
  const compactInputClass =
    'w-full h-11 sm:h-10 rounded-xl bg-white border border-[#DCE4EF] text-sm sm:text-xs text-[#0F172A] placeholder-[#94A3B8] focus:outline-none focus:border-[#0284C7] focus:ring-2 focus:ring-[#0284C7]/15 transition-colors';

  return (
    <div dir="ltr" className="min-h-screen bg-[#F4F6F9] text-[#0F172A] flex flex-col lg:grid lg:grid-cols-12">
      {/* Compact Mobile & Tablet Midnight Brand Header — keeps Sign In above the fold */}
      <header className="lg:hidden bg-[#0F1F38] text-[#F1F5F9] px-5 pt-7 pb-14 relative overflow-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-16 -right-16 w-56 h-56 rounded-full bg-[#0284C7]/15 blur-3xl"
        />
        <div className="relative z-10 max-w-md mx-auto flex flex-col items-center text-center space-y-2.5">
          <div className="w-16 h-16 rounded-2xl overflow-hidden ring-1 ring-white/20 shadow-lg">
            <Image
              src="/assets/aistudio/CampusX_Logo_8K_7deff48f.png"
              alt="CampusX Logo"
              width={128}
              height={128}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
              priority
            />
          </div>
          <p className="text-xs text-[#94A3B8]">
            Applied Science Private University · Student Workspace
          </p>
          <p className="text-sm font-medium text-[#E2E8F0] leading-snug max-w-xs [text-wrap:balance]">
            Lectures, campus navigation, and wellbeing support in one calm space.
          </p>
        </div>
      </header>

      {/* Desktop Left Signature CampusX Midnight Brand Panel */}
      <section className="hidden lg:flex lg:col-span-5 bg-[#0F1F38] text-[#F1F5F9] p-8 sm:p-12 lg:p-14 flex-col justify-between gap-10">
        <div className="relative z-10 flex items-center gap-3.5">
          <div className="w-14 h-14 rounded-2xl overflow-hidden shrink-0 ring-1 ring-white/20 shadow-md">
            <Image
              src="/assets/aistudio/CampusX_Logo_8K_7deff48f.png"
              alt="CampusX Logo"
              width={112}
              height={112}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
              priority
            />
          </div>
          <div>
            <div className="text-xl font-bold text-white tracking-tight leading-tight">
              CampusX
            </div>
            <div className="text-xs text-[#94A3B8] mt-0.5">
              Applied Science Private University
            </div>
          </div>
        </div>

        <div className="relative z-10 space-y-8 max-w-md">
          <div className="space-y-3">
            <p className="text-xs font-semibold tracking-wide text-[#38BDF8]">
              Student Workspace
            </p>
            <h1 className="text-3xl sm:text-4xl font-bold text-white tracking-tight leading-[1.18] [text-wrap:balance]">
              University life, thoughtfully organized.
            </h1>
            <p className="text-sm text-[#94A3B8] leading-relaxed">
              Navigate ASU buildings with live distance tracking, keep lectures and deadlines on schedule, and access private wellbeing support in one calm space.
            </p>
          </div>

          {/* Open borderless feature list with hairline dividers */}
          <div className="divide-y divide-white/[0.08] border-t border-white/[0.08]">
            <div className="py-4 flex items-start gap-3.5">
              <Compass className="w-4 h-4 text-[#38BDF8] shrink-0 mt-0.5" />
              <div>
                <div className="text-sm font-semibold text-[#F1F5F9]">Live Campus Navigation</div>
                <p className="text-xs text-[#94A3B8] mt-0.5 leading-relaxed">
                  Walking distance estimates, classroom decoding, and live ASU weather.
                </p>
              </div>
            </div>

            <div className="py-4 flex items-start gap-3.5">
              <Calendar className="w-4 h-4 text-[#38BDF8] shrink-0 mt-0.5" />
              <div>
                <div className="text-sm font-semibold text-[#F1F5F9]">Courses & Deadlines</div>
                <p className="text-xs text-[#94A3B8] mt-0.5 leading-relaxed">
                  Automatic conflict checks, timely reminders, and curated learning picks.
                </p>
              </div>
            </div>

            <div className="pt-4 flex items-start gap-3.5">
              <HeartHandshake className="w-4 h-4 text-[#38BDF8] shrink-0 mt-0.5" />
              <div>
                <div className="text-sm font-semibold text-[#F1F5F9]">Private Wellbeing Space</div>
                <p className="text-xs text-[#94A3B8] mt-0.5 leading-relaxed">
                  Bilingual, encrypted support and confidential campus counseling requests.
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="text-xs text-[#64748B]">
          Applied Science Private University · Amman, Jordan
        </div>
      </section>

      {/* Right Clean White Form Card on Alabaster Canvas */}
      <main className="flex-1 lg:col-span-7 flex flex-col justify-start lg:justify-center items-center px-4 pb-8 pt-0 sm:px-8 lg:py-10 lg:px-16 bg-[#F4F6F9]">
        <div className="w-full max-w-md -mt-8 lg:mt-0 relative z-10 bg-white rounded-3xl lg:rounded-2xl border border-[#E5EAF1] shadow-[0_14px_34px_-14px_rgba(15,31,56,0.16)] lg:shadow-none p-5 sm:p-8 space-y-5 sm:space-y-6">
          {mode !== 'forgot' ? (
            <>
              <div className="space-y-1">
                <h2 className="text-[22px] sm:text-3xl font-bold text-[#0F172A] tracking-tight">
                  {mode === 'login' ? 'Student Sign In' : 'Create Student Account'}
                </h2>
                <p className="text-sm text-[#475569] leading-snug">
                  {mode === 'login'
                    ? 'Enter your ASU University ID or email to continue.'
                    : 'Register your ASU student account and set up your timetable.'}
                </p>
              </div>

              {/* Clean Underline Tab Switcher (Full-width touch targets on mobile) */}
              <div className="grid grid-cols-2 sm:flex sm:items-center sm:gap-6 border-b border-[#E2E8F0]">
                <button
                  type="button"
                  onClick={() => switchMode('login')}
                  className={`min-h-[44px] sm:min-h-0 pb-3 pt-1 text-xs font-semibold inline-flex items-center justify-center sm:justify-start gap-1.5 border-b-2 -mb-px transition-colors cursor-pointer whitespace-nowrap ${
                    mode === 'login'
                      ? 'border-[#0284C7] text-[#0F172A]'
                      : 'border-transparent text-[#64748B] hover:text-[#0F172A]'
                  }`}
                >
                  <LogIn className="w-3.5 h-3.5" />
                  <span>Sign In</span>
                </button>
                <button
                  type="button"
                  onClick={() => switchMode('signup')}
                  className={`min-h-[44px] sm:min-h-0 pb-3 pt-1 text-xs font-semibold inline-flex items-center justify-center sm:justify-start gap-1.5 border-b-2 -mb-px transition-colors cursor-pointer whitespace-nowrap ${
                    mode === 'signup'
                      ? 'border-[#0284C7] text-[#0F172A]'
                      : 'border-transparent text-[#64748B] hover:text-[#0F172A]'
                  }`}
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>Create Account</span>
                </button>
              </div>
            </>
          ) : (
            <div className="space-y-3">
              <button
                type="button"
                onClick={() => switchMode('login')}
                className="inline-flex items-center gap-1.5 min-h-[36px] text-xs font-medium text-[#475569] hover:text-[#0F172A] transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Back to Sign In</span>
              </button>
              <div className="space-y-1.5">
                <h2 className="text-[22px] sm:text-3xl font-bold text-[#0F172A] tracking-tight">
                  {verifiedResetToken ? 'Set a New Password' : 'Reset Your Password'}
                </h2>
                <p className="text-sm text-[#475569] leading-relaxed">
                  {verifiedResetToken
                    ? 'Your student identity is verified. Create a new password for your account.'
                    : 'Verify your student account directly with your University ID, email, and phone number.'}
                </p>
              </div>
            </div>
          )}

          {errorMsg && (
            <div className="p-3 rounded-xl border border-[#FECDD3] bg-[#FFF1F2] text-[#BE123C] text-xs flex items-start gap-2.5 leading-relaxed">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div className="p-3 rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] text-[#047857] text-xs flex items-start gap-2.5 leading-relaxed">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{successMsg}</span>
            </div>
          )}

          {mode === 'login' && (
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="text-xs font-medium text-[#334155] block mb-1.5">
                  University ID or Email
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-[#94A3B8] absolute top-1/2 -translate-y-1/2 left-3.5" />
                  <input
                    type="text"
                    required
                    autoComplete="username"
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="e.g. 202110482 or student@asu.edu.jo"
                    className={`${inputClass} pl-10 pr-3.5`}
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-medium text-[#334155]">Password</label>
                  <button
                    type="button"
                    onClick={() => switchMode('forgot')}
                    className="text-xs font-medium text-[#0284C7] hover:text-[#0369A1] hover:underline py-1 cursor-pointer"
                  >
                    Forgot password?
                  </button>
                </div>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[#94A3B8] absolute top-1/2 -translate-y-1/2 left-3.5" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete="current-password"
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    placeholder="Enter your password"
                    className={`${inputClass} pl-10 pr-12`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    className="absolute top-1/2 -translate-y-1/2 right-1 w-10 h-10 flex items-center justify-center text-[#94A3B8] hover:text-[#0F172A] cursor-pointer"
                    aria-label="Toggle password visibility"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full h-12 sm:h-11 rounded-xl bg-[#0F1F38] hover:bg-[#192F52] active:scale-[0.99] text-white font-semibold text-sm flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-55 disabled:cursor-not-allowed"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Signing In...</span>
                  </>
                ) : (
                  <>
                    <LogIn className="w-4 h-4" />
                    <span>Sign In</span>
                  </>
                )}
              </button>
            </form>
          )}

          {mode === 'forgot' && !verifiedResetToken && (
            <form onSubmit={handleVerifyIdentity} className="space-y-4">
              <div>
                <label className="text-xs font-medium text-[#334155] block mb-1.5">
                  University ID
                </label>
                <div className="relative">
                  <Hash className="w-4 h-4 text-[#94A3B8] absolute top-1/2 -translate-y-1/2 left-3.5" />
                  <input
                    type="text"
                    required
                    value={resetUniversityId}
                    onChange={(e) => setResetUniversityId(e.target.value)}
                    placeholder="e.g. 202110482"
                    className={`${inputClass} pl-10 pr-3.5 font-mono`}
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-medium text-[#334155] block mb-1.5">
                  Registered Email
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-[#94A3B8] absolute top-1/2 -translate-y-1/2 left-3.5" />
                  <input
                    type="email"
                    required
                    autoComplete="email"
                    value={resetEmail}
                    onChange={(e) => setResetEmail(e.target.value)}
                    placeholder="student@asu.edu.jo"
                    className={`${inputClass} pl-10 pr-3.5`}
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-medium text-[#334155] block mb-1.5">
                  Registered Phone Number
                </label>
                <div className="relative">
                  <Phone className="w-4 h-4 text-[#94A3B8] absolute top-1/2 -translate-y-1/2 left-3.5" />
                  <input
                    type="tel"
                    required
                    value={resetPhone}
                    onChange={(e) => setResetPhone(e.target.value)}
                    placeholder="079xxxxxxx"
                    className={`${inputClass} pl-10 pr-3.5 font-mono`}
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full h-12 sm:h-11 rounded-xl bg-[#0F1F38] hover:bg-[#192F52] active:scale-[0.99] text-white font-semibold text-sm flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-55"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Verifying Account...</span>
                  </>
                ) : (
                  <>
                    <ShieldCheck className="w-4 h-4" />
                    <span>Verify & Continue</span>
                  </>
                )}
              </button>
            </form>
          )}

          {mode === 'forgot' && verifiedResetToken && (
            <form onSubmit={handleCompleteDirectReset} className="space-y-4">
              <div>
                <label className="text-xs font-medium text-[#334155] block mb-1.5">
                  New Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[#94A3B8] absolute top-1/2 -translate-y-1/2 left-3.5" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete="new-password"
                    value={resetNewPassword}
                    onChange={(e) => setResetNewPassword(e.target.value)}
                    placeholder="Choose a strong password"
                    className={`${inputClass} pl-10 pr-12`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    className="absolute top-1/2 -translate-y-1/2 right-1 w-10 h-10 flex items-center justify-center text-[#94A3B8] hover:text-[#0F172A] cursor-pointer"
                    aria-label="Toggle password visibility"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="text-xs font-medium text-[#334155] block mb-1.5">
                  Confirm New Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[#94A3B8] absolute top-1/2 -translate-y-1/2 left-3.5" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete="new-password"
                    value={resetConfirmPassword}
                    onChange={(e) => setResetConfirmPassword(e.target.value)}
                    placeholder="Re-enter your new password"
                    className={`${inputClass} pl-10 pr-3.5`}
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-x-3 gap-y-1.5 pt-1">
                {resetPasswordRules.map((r) => (
                  <span
                    key={r.label}
                    className={`text-[11px] inline-flex items-center gap-1 ${
                      r.ok ? 'text-[#059669] font-medium' : 'text-[#64748B]'
                    }`}
                  >
                    <CheckCircle2
                      className={`w-3 h-3 ${r.ok ? 'text-[#059669]' : 'text-[#CBD5E1]'}`}
                    />
                    {r.label}
                  </span>
                ))}
              </div>

              <button
                type="submit"
                disabled={isSubmitting || !resetPasswordRules.every((r) => r.ok)}
                className="w-full h-12 sm:h-11 rounded-xl bg-[#0F1F38] hover:bg-[#192F52] active:scale-[0.99] disabled:opacity-45 disabled:cursor-not-allowed text-white font-semibold text-sm flex items-center justify-center gap-2 transition-all cursor-pointer"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Updating Password...</span>
                  </>
                ) : (
                  <span>Update Password</span>
                )}
              </button>
            </form>
          )}

          {mode === 'signup' && (
            <form onSubmit={handleSignup} className="space-y-3.5 text-xs">
              {/* University ID Auto-Fill Card */}
              <div className="p-3.5 rounded-xl bg-[#F0F9FF]/70 border border-[#BAE6FD] space-y-2.5">
                <input
                  ref={idCardInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleUniversityIdUpload}
                  className="hidden"
                />
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-white border border-[#BAE6FD] text-[#0284C7] flex items-center justify-center shrink-0">
                      <IdCard className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[#0F172A]">
                        Scan University ID Card · قراءة الهوية الجامعية
                      </div>
                      <div className="text-[11px] text-[#475569]">
                        Upload your ASU student ID to auto-fill your registration details.
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={isScanningId}
                    onClick={() => idCardInputRef.current?.click()}
                    className="h-9 px-3 rounded-lg bg-[#0F1F38] hover:bg-[#192F52] disabled:opacity-50 text-white font-semibold text-[11px] inline-flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors"
                  >
                    {isScanningId ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Reading...</span>
                      </>
                    ) : (
                      <>
                        <Upload className="w-3.5 h-3.5" />
                        <span>Upload ID</span>
                      </>
                    )}
                  </button>
                </div>

                {idCardPreview && !idInappropriateWarning && (
                  <div className="flex items-center gap-2.5 pt-1">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={idCardPreview}
                      alt="University ID preview"
                      className="w-12 h-8 rounded object-cover border border-[#BAE6FD] shrink-0"
                    />
                    <span className="text-[11px] text-[#0369A1] font-medium">
                      {isScanningId ? 'Extracting student info...' : 'ID card image processed'}
                    </span>
                  </div>
                )}

                {idInappropriateWarning && (
                  <div className="p-2.5 rounded-lg bg-[#FFF1F2] border border-[#FECDD3] text-[#9F1239] text-[11px] flex items-start gap-2">
                    <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-[#BE123C]" />
                    <span>{idInappropriateWarning}</span>
                  </div>
                )}

                {idScanSuccess && (
                  <div className="p-2.5 rounded-lg bg-[#ECFDF5] border border-[#A7F3D0] text-[#047857] text-[11px] flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{idScanSuccess}</span>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-medium text-[#334155] block mb-1">Full Name</label>
                  <div className="relative">
                    <User className="w-4 h-4 text-[#94A3B8] absolute top-1/2 -translate-y-1/2 left-3" />
                    <input
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Full Name"
                      className={`${compactInputClass} pl-9 pr-3`}
                    />
                  </div>
                </div>

                <div>
                  <label className="font-medium text-[#334155] block mb-1">University ID</label>
                  <div className="relative">
                    <Hash className="w-4 h-4 text-[#94A3B8] absolute top-1/2 -translate-y-1/2 left-3" />
                    <input
                      type="text"
                      required
                      value={universityId}
                      onChange={(e) => setUniversityId(e.target.value)}
                      placeholder="202310455"
                      className={`${compactInputClass} font-mono pl-9 pr-3`}
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-medium text-[#334155] block mb-1">University Email</label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-[#94A3B8] absolute top-1/2 -translate-y-1/2 left-3" />
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="name@asu.edu.jo"
                      className={`${compactInputClass} pl-9 pr-3`}
                    />
                  </div>
                </div>

                <div>
                  <label className="font-medium text-[#334155] block mb-1">Phone Number</label>
                  <div className="relative">
                    <Phone className="w-4 h-4 text-[#94A3B8] absolute top-1/2 -translate-y-1/2 left-3" />
                    <input
                      type="tel"
                      required
                      value={phoneNumber}
                      onChange={(e) => setPhoneNumber(e.target.value)}
                      placeholder="079xxxxxxx"
                      className={`${compactInputClass} font-mono pl-9 pr-3`}
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="font-medium text-[#334155] block mb-1">ASU Faculty</label>
                <div className="relative">
                  <Building2 className="w-4 h-4 text-[#94A3B8] absolute top-1/2 -translate-y-1/2 left-3" />
                  <select
                    value={faculty}
                    onChange={(e) => setFaculty(e.target.value)}
                    className={`${compactInputClass} pl-9 pr-3`}
                  >
                    {academicFaculties.map((b) => (
                      <option key={b.code} value={b.nameEn}>
                        {b.nameEn} (Bldg {b.code})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="font-medium text-[#334155] block mb-1">Major</label>
                  <div className="relative">
                    <GraduationCap className="w-4 h-4 text-[#94A3B8] absolute top-1/2 -translate-y-1/2 left-3" />
                    <input
                      type="text"
                      required
                      value={major}
                      onChange={(e) => setMajor(e.target.value)}
                      placeholder="Software Engineering"
                      className={`${compactInputClass} pl-9 pr-3`}
                    />
                  </div>
                </div>

                <div>
                  <label className="font-medium text-[#334155] block mb-1">Year</label>
                  <select
                    value={academicYear}
                    onChange={(e) => setAcademicYear(Number(e.target.value))}
                    className={`${compactInputClass} px-3`}
                  >
                    {[1, 2, 3, 4, 5, 6].map((y) => (
                      <option key={y} value={y}>
                        Year {y}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="font-medium text-[#334155] block mb-1">Password</label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[#94A3B8] absolute top-1/2 -translate-y-1/2 left-3" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={8}
                    value={signupPassword}
                    onChange={(e) => setSignupPassword(e.target.value)}
                    placeholder="Min 8 chars, upper, lower & number"
                    className={`${compactInputClass} pl-9 pr-11`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    className="absolute top-1/2 -translate-y-1/2 right-0.5 w-10 h-10 flex items-center justify-center text-[#94A3B8] hover:text-[#0F172A] cursor-pointer"
                    aria-label="Toggle password visibility"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                <div className="flex flex-wrap gap-x-3 gap-y-1 mt-2">
                  {signupRules.map((r) => (
                    <span
                      key={r.label}
                      className={`text-[11px] inline-flex items-center gap-1 ${
                        r.ok ? 'text-[#059669] font-medium' : 'text-[#64748B]'
                      }`}
                    >
                      <CheckCircle2
                        className={`w-3 h-3 ${r.ok ? 'text-[#059669]' : 'text-[#CBD5E1]'}`}
                      />
                      {r.label}
                    </span>
                  ))}
                </div>
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full h-12 sm:h-11 rounded-xl bg-[#0F1F38] hover:bg-[#192F52] active:scale-[0.99] text-white font-semibold text-sm flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-55 mt-1"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Creating Account...</span>
                  </>
                ) : (
                  <>
                    <UserPlus className="w-4 h-4" />
                    <span>Create Account & Continue</span>
                  </>
                )}
              </button>
            </form>
          )}
        </div>

        {/* Quiet mobile footer highlights — clean unboxed metadata */}
        <footer className="lg:hidden mt-6 max-w-md w-full text-center space-y-2 px-2">
          <p className="text-[11px] font-medium text-[#475569] leading-relaxed">
            Campus Navigation · Courses & Deadlines · Private Wellbeing
          </p>
          <p className="text-[11px] text-[#94A3B8]">
            Applied Science Private University · Amman, Jordan
          </p>
        </footer>
      </main>
    </div>
  );
}
