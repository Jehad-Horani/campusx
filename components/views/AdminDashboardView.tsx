'use client';

import React, { useState, useEffect } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useStore } from '@/lib/store';
import { Student, CommunityEvent, Announcement, CampusIncident, IncidentStatus } from '@/types/campusx';
import type { CounselorPublicProfile } from '@/lib/mental-health/types';
import { ASU_BUILDINGS } from '@/lib/asu-campus';
import {
  ShieldCheck,
  Users,
  Calendar,
  Megaphone,
  Check,
  X,
  Plus,
  Trash2,
  Search,
  Edit2,
  LogOut,
  Lock,
  UserPlus,
  Camera,
  Loader2,
  ArrowLeft,
  Database,
  AlertCircle,
  HeartHandshake,
  Eye,
  EyeOff,
  RefreshCw,
  UserCheck,
  UserX,
  KeyRound,
} from 'lucide-react';

export function AdminDashboardView() {
  const {
    isAdminAuthenticated,
    currentAdmin,
    loginAdmin,
    logoutAdmin,
    studentsDirectory,
    adminUpdateStudent,
    adminDeleteStudent,
    adminAccounts,
    createAdminAccount,
    deleteAdminAccount,
    counselorAccounts,
    isLoadingCounselors,
    counselorsError,
    refreshCounselorAccounts,
    createCounselorAccountAdmin,
    updateCounselorAccountAdmin,
    deleteCounselorAccountAdmin,
    events,
    approveEvent,
    rejectEvent,
    deleteEvent,
    campusIncidents,
    updateIncidentStatus,
    deleteCampusIncident,
    announcements,
    addAnnouncement,
    deleteAnnouncement,
    supabaseConnected,
  } = useStore();

  // Admin Login Form
  const [loginUser, setLoginUser] = useState('');
  const [loginPass, setLoginPass] = useState('');
  const [loginError, setLoginError] = useState<string | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  // Admin Tabs
  const [activeTab, setActiveTab] = useState<
    'users' | 'counselors' | 'admins' | 'events' | 'reports' | 'announcements'
  >('users');

  useEffect(() => {
    if (typeof window === 'undefined') return;
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
  }, [activeTab, isAdminAuthenticated]);

  // Users Search & Edit Modal
  const [userSearch, setUserSearch] = useState('');
  const [editingStudent, setEditingStudent] = useState<Student | null>(null);
  const [editFullName, setEditFullName] = useState('');
  const [editUniversityId, setEditUniversityId] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editFaculty, setEditFaculty] = useState('');
  const [editMajor, setEditMajor] = useState('');
  const [editYear, setEditYear] = useState(1);
  const [editStatus, setEditStatus] = useState<'active' | 'suspended'>('active');
  const [isSavingStudent, setIsSavingStudent] = useState(false);

  // Counselors Management State
  const [counselorSearch, setCounselorSearch] = useState('');
  const [newCnsFullName, setNewCnsFullName] = useState('');
  const [newCnsEmail, setNewCnsEmail] = useState('');
  const [newCnsPassword, setNewCnsPassword] = useState('');
  const [showNewCnsPassword, setShowNewCnsPassword] = useState(false);
  const [newCnsRole, setNewCnsRole] = useState<'counselor' | 'supervisor'>('counselor');
  const [newCnsTitle, setNewCnsTitle] = useState('University Counselor');
  const [newCnsSpec, setNewCnsSpec] = useState('Student Wellness & Academic Support');
  const [newCnsOffice, setNewCnsOffice] = useState('Building 10 — Deanship of Student Affairs');
  const [counselorCreateError, setCounselorCreateError] = useState<string | null>(null);
  const [counselorCreateSuccess, setCounselorCreateSuccess] = useState<{
    fullName: string;
    email: string;
    role: string;
  } | null>(null);
  const [isCreatingCounselor, setIsCreatingCounselor] = useState(false);
  const [isRefreshingCounselors, setIsRefreshingCounselors] = useState(false);

  // Edit Counselor Modal State
  const [editingCounselor, setEditingCounselor] = useState<CounselorPublicProfile | null>(null);
  const [editCnsFullName, setEditCnsFullName] = useState('');
  const [editCnsEmail, setEditCnsEmail] = useState('');
  const [editCnsRole, setEditCnsRole] = useState<'counselor' | 'supervisor'>('counselor');
  const [editCnsTitle, setEditCnsTitle] = useState('');
  const [editCnsSpec, setEditCnsSpec] = useState('');
  const [editCnsOffice, setEditCnsOffice] = useState('');
  const [editCnsActive, setEditCnsActive] = useState(true);
  const [editCnsNewPassword, setEditCnsNewPassword] = useState('');
  const [showEditCnsPassword, setShowEditCnsPassword] = useState(false);
  const [counselorEditError, setCounselorEditError] = useState<string | null>(null);
  const [isSavingCounselor, setIsSavingCounselor] = useState(false);

  // Create New Admin Form
  const [newAdmUsername, setNewAdmUsername] = useState('');
  const [newAdmPassword, setNewAdmPassword] = useState('');
  const [newAdmFullName, setNewAdmFullName] = useState('');
  const [newAdmDept, setNewAdmDept] = useState('');
  const [adminCreateError, setAdminCreateError] = useState<string | null>(null);
  const [isCreatingAdmin, setIsCreatingAdmin] = useState(false);

  // Announcement Form
  const [ancTitle, setAncTitle] = useState('');
  const [ancContent, setAncContent] = useState('');
  const [ancCategory, setAncCategory] = useState<'Academic' | 'Registration' | 'Campus' | 'Important'>('Academic');
  const [isPublishingAnc, setIsPublishingAnc] = useState(false);

  // Generic busy guard for row action buttons
  const [busyActionId, setBusyActionId] = useState<string | null>(null);

  // Auto-load counselor accounts from the database when authenticated or when opening the Counselors tab
  useEffect(() => {
    if (!isAdminAuthenticated) return;
    if (activeTab === 'counselors') {
      void refreshCounselorAccounts();
    }
  }, [isAdminAuthenticated, activeTab, refreshCounselorAccounts]);

  const runRowAction = async (key: string, fn: () => Promise<void>) => {
    if (busyActionId) return;
    setBusyActionId(key);
    try {
      await fn();
    } finally {
      setBusyActionId(null);
    }
  };

  const handleAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isLoggingIn) return;
    setLoginError(null);
    setIsLoggingIn(true);
    try {
      const res = await loginAdmin(loginUser, loginPass);
      if (!res.ok) {
        setLoginError(res.error || 'Invalid administrator credentials.');
      }
    } finally {
      setIsLoggingIn(false);
    }
  };

  const openEditStudent = (s: Student) => {
    setEditingStudent(s);
    setEditFullName(s.fullName);
    setEditUniversityId(s.universityId);
    setEditEmail(s.email);
    setEditPhone(s.phoneNumber);
    setEditFaculty(s.faculty);
    setEditMajor(s.major);
    setEditYear(s.academicYear);
    setEditStatus(s.status || 'active');
  };

  const handleSaveStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingStudent || isSavingStudent) return;
    setIsSavingStudent(true);
    try {
      await adminUpdateStudent(editingStudent.studentId, {
        fullName: editFullName,
        universityId: editUniversityId,
        email: editEmail,
        phoneNumber: editPhone,
        faculty: editFaculty,
        major: editMajor,
        academicYear: Number(editYear),
        status: editStatus,
      });
      setEditingStudent(null);
    } finally {
      setIsSavingStudent(false);
    }
  };

  const handleCreateAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isCreatingAdmin) return;
    setAdminCreateError(null);
    setIsCreatingAdmin(true);
    try {
      const res = await createAdminAccount({
        username: newAdmUsername,
        password: newAdmPassword,
        fullName: newAdmFullName,
        department: newAdmDept,
      });
      if (!res.ok) {
        setAdminCreateError(res.error || 'Could not create admin account');
      } else {
        setNewAdmUsername('');
        setNewAdmPassword('');
        setNewAdmFullName('');
        setNewAdmDept('');
      }
    } finally {
      setIsCreatingAdmin(false);
    }
  };

  const handleCreateCounselor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isCreatingCounselor) return;
    setCounselorCreateError(null);
    setCounselorCreateSuccess(null);

    const pwd = newCnsPassword;
    if (pwd.length < 8 || !/[A-Z]/.test(pwd) || !/[a-z]/.test(pwd) || !/\d/.test(pwd)) {
      setCounselorCreateError(
        'Password must be at least 8 characters and include an uppercase letter, a lowercase letter, and a number (e.g. Counselor2026).'
      );
      return;
    }

    setIsCreatingCounselor(true);
    try {
      const submittedName = newCnsFullName.trim();
      const submittedEmail = newCnsEmail.trim().toLowerCase();
      const submittedRole = newCnsRole;
      const res = await createCounselorAccountAdmin({
        fullName: submittedName,
        email: submittedEmail,
        password: newCnsPassword,
        role: submittedRole,
        displayTitle: newCnsTitle.trim() || 'University Counselor',
        specialization: newCnsSpec.trim() || 'Student Wellness & Academic Support',
        officeLocation: newCnsOffice.trim() || 'Building 10 — Deanship of Student Affairs',
      });
      if (!res.ok) {
        setCounselorCreateError(res.error || 'Could not create counselor account.');
      } else {
        setCounselorCreateSuccess({
          fullName: res.counselor?.fullName || submittedName,
          email: res.counselor?.email || submittedEmail,
          role: res.counselor?.role || submittedRole,
        });
        setNewCnsFullName('');
        setNewCnsEmail('');
        setNewCnsPassword('');
        setShowNewCnsPassword(false);
        setNewCnsRole('counselor');
        setNewCnsTitle('University Counselor');
        setNewCnsSpec('Student Wellness & Academic Support');
        setNewCnsOffice('Building 10 — Deanship of Student Affairs');
      }
    } finally {
      setIsCreatingCounselor(false);
    }
  };

  const openEditCounselor = (c: CounselorPublicProfile) => {
    setEditingCounselor(c);
    setEditCnsFullName(c.fullName);
    setEditCnsEmail(c.email);
    setEditCnsRole(c.role);
    setEditCnsTitle(c.displayTitle);
    setEditCnsSpec(c.specialization);
    setEditCnsOffice(c.officeLocation);
    setEditCnsActive(c.isActive);
    setEditCnsNewPassword('');
    setShowEditCnsPassword(false);
    setCounselorEditError(null);
  };

  const handleSaveCounselor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCounselor || isSavingCounselor) return;
    setCounselorEditError(null);
    setIsSavingCounselor(true);
    try {
      const res = await updateCounselorAccountAdmin(editingCounselor.id, {
        fullName: editCnsFullName.trim(),
        email: editCnsEmail.trim(),
        role: editCnsRole,
        displayTitle: editCnsTitle.trim(),
        specialization: editCnsSpec.trim(),
        officeLocation: editCnsOffice.trim(),
        isActive: editCnsActive,
        newPassword: editCnsNewPassword.trim() || undefined,
      });
      if (!res.ok) {
        setCounselorEditError(res.error || 'Could not update counselor account.');
      } else {
        setEditingCounselor(null);
      }
    } finally {
      setIsSavingCounselor(false);
    }
  };

  const handleRefreshCounselors = async () => {
    if (isRefreshingCounselors) return;
    setIsRefreshingCounselors(true);
    try {
      await refreshCounselorAccounts();
    } finally {
      setIsRefreshingCounselors(false);
    }
  };

  const handleCreateAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isPublishingAnc || !ancTitle.trim()) return;
    setIsPublishingAnc(true);
    try {
      await addAnnouncement({
        title: ancTitle.trim(),
        content: ancContent.trim(),
        category: ancCategory,
        author: currentAdmin?.fullName || 'Campus Administration',
      });
      setAncTitle('');
      setAncContent('');
    } finally {
      setIsPublishingAnc(false);
    }
  };

  // --- DEDICATED ISOLATED ADMIN LOGIN GATE ---
  if (!isAdminAuthenticated || !currentAdmin) {
    return (
      <div
        dir="ltr"
        className="min-h-screen bg-[#F7F9FC] text-[#0F172A] flex flex-col justify-between p-4 sm:p-6"
      >
        <header className="max-w-5xl w-full mx-auto flex items-center justify-between py-2">
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-xs font-semibold text-[#475569] hover:text-[#0F172A] transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Return to CampusX</span>
          </Link>
          <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#64748B]">
            Restricted Access
          </span>
        </header>

        <main className="w-full max-w-md mx-auto my-8">
          <div className="rounded-2xl bg-white border border-[#E2E8F0] p-6 sm:p-8 shadow-sm space-y-6">
            <div className="text-center space-y-2.5">
              <div className="w-14 h-14 rounded-2xl overflow-hidden ring-1 ring-[#0F172A]/10 shadow-md mx-auto">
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
              <h1 className="text-xl sm:text-2xl font-extrabold text-[#0F172A] tracking-tight">
                Admin Console Sign In
              </h1>
              <p className="text-xs text-[#64748B] leading-relaxed">
                Dedicated administrative gateway for managing student records, university announcements, community events, and campus problem reports.
              </p>
            </div>

            {loginError && (
              <div className="p-3.5 rounded-xl bg-[#FFF1F2] border border-[#FECDD3] text-[#BE123C] text-xs font-medium flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{loginError}</span>
              </div>
            )}

            <form onSubmit={handleAdminLogin} className="space-y-4 text-xs">
              <div>
                <label className="font-semibold text-[#0F172A] block mb-1.5">Username</label>
                <input
                  type="text"
                  required
                  autoComplete="username"
                  value={loginUser}
                  onChange={(e) => setLoginUser(e.target.value)}
                  placeholder="Enter admin username"
                  className="w-full h-11 px-3.5 rounded-xl bg-white border border-[#DCE4EF] text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#0284C7]"
                />
              </div>

              <div>
                <label className="font-semibold text-[#0F172A] block mb-1.5">Password</label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[#64748B] absolute top-3.5 left-3.5" />
                  <input
                    type="password"
                    required
                    autoComplete="current-password"
                    value={loginPass}
                    onChange={(e) => setLoginPass(e.target.value)}
                    placeholder="••••••••"
                    className="w-full h-11 rounded-xl bg-white border border-[#DCE4EF] text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#0284C7] pl-10 pr-3.5"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={isLoggingIn}
                className="w-full h-11 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {isLoggingIn ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Verifying Credentials...</span>
                  </>
                ) : (
                  <span>Sign In to Admin Console</span>
                )}
              </button>
            </form>
          </div>
        </main>

        <footer className="text-center text-[11px] text-[#64748B] py-2">
          CampusX Administrative Security Gate · Applied Science Private University
        </footer>
      </div>
    );
  }

  // --- AUTHENTICATED ADMIN CONSOLE ---
  const filteredStudents = studentsDirectory.filter(
    (s) =>
      !userSearch ||
      s.fullName.toLowerCase().includes(userSearch.toLowerCase()) ||
      s.universityId.includes(userSearch) ||
      s.email.toLowerCase().includes(userSearch.toLowerCase()) ||
      s.major.toLowerCase().includes(userSearch.toLowerCase())
  );

  const filteredCounselors = counselorAccounts.filter((c) => {
    const q = counselorSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      c.fullName.toLowerCase().includes(q) ||
      c.email.toLowerCase().includes(q) ||
      c.displayTitle.toLowerCase().includes(q) ||
      c.specialization.toLowerCase().includes(q) ||
      c.officeLocation.toLowerCase().includes(q)
    );
  });

  const pendingEvents = events.filter((e) => e.status === 'pending');

  return (
    <div dir="ltr" className="min-h-screen bg-[#F7F9FC] text-[#0F172A] p-4 sm:p-6 lg:p-8">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Top Admin Header */}
        <header className="p-5 sm:p-6 rounded-2xl bg-white border border-[#E2E8F0] text-[#0F172A] flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl overflow-hidden ring-1 ring-[#0F172A]/10 shadow-xs shrink-0">
              <Image
                src="/assets/aistudio/CampusX_Logo_8K_7deff48f.png"
                alt="CampusX"
                width={96}
                height={96}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
                priority
              />
            </div>
            <div>
              <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#0284C7]">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>CampusX Admin Console</span>
              </div>
              <h1 className="text-xl sm:text-2xl font-extrabold text-[#0F172A] mt-0.5 tracking-tight">
                {currentAdmin.fullName}{' '}
                <span className="font-mono text-sm font-semibold text-[#0284C7]">
                  (@{currentAdmin.username})
                </span>
              </h1>
              <div className="text-[11px] text-[#475569] flex items-center gap-2 mt-0.5">
                <span>{currentAdmin.department}</span>
                <span>·</span>
                <span className="inline-flex items-center gap-1">
                  <Database className="w-3 h-3" />
                  {supabaseConnected ? 'Supabase Synced' : 'Local Preview'}
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/counselor"
              className="h-10 px-4 rounded-xl bg-[#EEF3F9] hover:bg-[#E2ECF7] border border-[#DCE4EF] text-xs font-semibold text-[#0F172A] flex items-center gap-1.5 transition-colors"
            >
              <HeartHandshake className="w-3.5 h-3.5 text-[#0284C7]" />
              <span>Counselor Portal</span>
            </Link>
            <Link
              href="/"
              className="h-10 px-4 rounded-xl bg-[#F7F9FC] hover:bg-[#EEF3F9] border border-[#DCE4EF] text-xs font-semibold text-[#0F172A] flex items-center transition-colors"
            >
              Student Portal
            </Link>
            <button
              type="button"
              onClick={logoutAdmin}
              className="h-10 px-4 rounded-xl bg-[#0D1628] hover:bg-[#16233E] text-white text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4 text-[#38BDF8]" />
              <span>Sign Out</span>
            </button>
          </div>
        </header>

        {/* Stats Strip */}
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4">
          <div className="p-4 sm:p-5 rounded-2xl bg-white border border-[#E2E8F0]">
            <div className="text-xs text-[#64748B] font-semibold">Registered Students</div>
            <div className="text-2xl sm:text-3xl font-extrabold text-[#0F172A] font-mono mt-1 tabular-nums">
              {studentsDirectory.length}
            </div>
          </div>
          <div className="p-4 sm:p-5 rounded-2xl bg-white border border-[#E2E8F0]">
            <div className="text-xs text-[#64748B] font-semibold">Counselors</div>
            <div className="text-2xl sm:text-3xl font-extrabold text-[#0284C7] font-mono mt-1 tabular-nums">
              {counselorAccounts.length}
            </div>
          </div>
          <div className="p-4 sm:p-5 rounded-2xl bg-white border border-[#E2E8F0]">
            <div className="text-xs text-[#64748B] font-semibold">Admin Accounts</div>
            <div className="text-2xl sm:text-3xl font-extrabold text-[#0F172A] font-mono mt-1 tabular-nums">
              {adminAccounts.length}
            </div>
          </div>
          <div className="p-4 sm:p-5 rounded-2xl bg-white border border-[#E2E8F0]">
            <div className="text-xs text-[#64748B] font-semibold">Pending Events</div>
            <div className="text-2xl sm:text-3xl font-extrabold text-[#B45309] font-mono mt-1 tabular-nums">
              {pendingEvents.length}
            </div>
          </div>
          <div className="p-4 sm:p-5 rounded-2xl bg-white border border-[#E2E8F0] col-span-2 md:col-span-1">
            <div className="text-xs text-[#64748B] font-semibold">Problem Reports</div>
            <div className="text-2xl sm:text-3xl font-extrabold text-[#0F172A] font-mono mt-1 tabular-nums">
              {campusIncidents.length}
            </div>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex items-center gap-2 overflow-x-auto pb-2 border-b border-[#E2E8F0]">
          {[
            { id: 'users', label: `Students (${studentsDirectory.length})`, icon: Users },
            {
              id: 'counselors',
              label: `Counselors (${counselorAccounts.length})`,
              icon: HeartHandshake,
            },
            { id: 'admins', label: `Admins (${adminAccounts.length})`, icon: ShieldCheck },
            { id: 'events', label: `Events (${pendingEvents.length})`, icon: Calendar },
            { id: 'reports', label: `Reports (${campusIncidents.length})`, icon: Camera },
            { id: 'announcements', label: 'Announcements', icon: Megaphone },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id as typeof activeTab)}
                className={`h-10 px-4 rounded-xl text-xs font-semibold flex items-center gap-2 whitespace-nowrap cursor-pointer transition-colors ${
                  active
                    ? 'bg-[#0284C7] text-white'
                    : 'bg-white text-[#475569] border border-[#E2E8F0] hover:border-[#0284C7]/30 hover:text-[#0F172A]'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* TAB 1: USERS MANAGEMENT */}
        {activeTab === 'users' && (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <h2 className="text-base font-bold text-[#0F172A]">Registered Students Management</h2>
              <div className="relative w-full sm:w-72">
                <Search className="w-4 h-4 text-[#64748B] absolute top-3 left-3.5" />
                <input
                  type="text"
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  placeholder="Search by name, ID, or major..."
                  className="w-full h-10 rounded-xl bg-white border border-[#DCE4EF] text-xs text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#0284C7] pl-10 pr-3"
                />
              </div>
            </div>

            {filteredStudents.length === 0 ? (
              <div className="p-10 rounded-2xl bg-white border border-[#E2E8F0] text-center text-xs text-[#64748B]">
                No students match your search query.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {filteredStudents.map((s) => {
                  const delKey = `del_std_${s.studentId}`;
                  const isBusy = busyActionId === delKey;
                  return (
                    <div
                      key={s.studentId}
                      className="p-4 sm:p-5 rounded-2xl bg-white border border-[#E2E8F0] flex flex-col justify-between gap-3 text-xs"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-bold text-[#0F172A] leading-snug break-words">
                              {s.fullName}
                            </span>
                            <span className="font-mono text-[11px] font-semibold text-[#0F172A] bg-[#EEF3F9] border border-[#E2E8F0] px-2 py-0.5 rounded-md">
                              {s.universityId}
                            </span>
                          </div>
                          <div className="text-[#475569]">
                            {s.faculty} · {s.major}
                          </div>
                          <div className="text-[#64748B] font-mono text-[11px] break-all">
                            {s.email} {s.phoneNumber ? `· ${s.phoneNumber}` : ''}
                          </div>
                        </div>

                        <span
                          className={`text-[10px] font-bold px-2.5 py-1 rounded-lg border shrink-0 ${
                            s.status === 'suspended'
                              ? 'bg-[#FFF1F2] text-[#BE123C] border-[#FECDD3]'
                              : 'bg-[#ECFDF5] text-[#047857] border-[#A7F3D0]'
                          }`}
                        >
                          {s.status === 'suspended' ? 'Suspended' : 'Active'}
                        </span>
                      </div>

                      <div className="pt-3 border-t border-[#E2E8F0] flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => openEditStudent(s)}
                          disabled={Boolean(busyActionId)}
                          className="h-9 px-3.5 rounded-xl bg-[#EEF3F9] hover:bg-[#1E2F4C] text-[#0F172A] font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => runRowAction(delKey, () => adminDeleteStudent(s.studentId))}
                          disabled={Boolean(busyActionId)}
                          className="h-9 px-3.5 rounded-xl bg-[#FFF1F2] hover:bg-[#FFE4E6] text-[#BE123C] border border-[#FECDD3] font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          {isBusy ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Trash2 className="w-3.5 h-3.5" />
                          )}
                          <span>{isBusy ? 'Deleting...' : 'Delete'}</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 2: ADMIN ACCOUNTS MANAGEMENT */}
        {activeTab === 'admins' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-5 p-5 sm:p-6 rounded-2xl bg-white border border-[#E2E8F0] space-y-4 text-xs">
              <h2 className="text-base font-bold text-[#0F172A] flex items-center gap-2">
                <UserPlus className="w-4 h-4" />
                <span>Create New Admin Account</span>
              </h2>
              {adminCreateError && (
                <div className="p-3 rounded-xl bg-[#FFF1F2] border border-[#FECDD3] text-[#BE123C] font-medium">
                  {adminCreateError}
                </div>
              )}
              <form onSubmit={handleCreateAdmin} className="space-y-3.5">
                <div>
                  <label className="font-semibold text-[#0F172A] block mb-1">Username *</label>
                  <input
                    type="text"
                    required
                    value={newAdmUsername}
                    onChange={(e) => setNewAdmUsername(e.target.value)}
                    placeholder="admin.affairs"
                    className="w-full h-10 px-3 rounded-xl bg-white border border-[#DCE4EF] text-[#0F172A] focus:outline-none focus:border-[#0284C7]"
                  />
                </div>
                <div>
                  <label className="font-semibold text-[#0F172A] block mb-1">
                    Password * <span className="font-normal text-[#64748B]">(8+ chars, upper, lower, number)</span>
                  </label>
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={newAdmPassword}
                    onChange={(e) => setNewAdmPassword(e.target.value)}
                    placeholder="Strong password"
                    className="w-full h-10 px-3 rounded-xl bg-white border border-[#DCE4EF] text-[#0F172A] focus:outline-none focus:border-[#0284C7]"
                  />
                </div>
                <div>
                  <label className="font-semibold text-[#0F172A] block mb-1">Full Name</label>
                  <input
                    type="text"
                    value={newAdmFullName}
                    onChange={(e) => setNewAdmFullName(e.target.value)}
                    placeholder="Administrator Name"
                    className="w-full h-10 px-3 rounded-xl bg-white border border-[#DCE4EF] text-[#0F172A] focus:outline-none focus:border-[#0284C7]"
                  />
                </div>
                <div>
                  <label className="font-semibold text-[#0F172A] block mb-1">Department</label>
                  <input
                    type="text"
                    value={newAdmDept}
                    onChange={(e) => setNewAdmDept(e.target.value)}
                    placeholder="Deanship of Student Affairs"
                    className="w-full h-10 px-3 rounded-xl bg-white border border-[#DCE4EF] text-[#0F172A] focus:outline-none focus:border-[#0284C7]"
                  />
                </div>
                <button
                  type="submit"
                  disabled={isCreatingAdmin}
                  className="w-full h-11 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] text-white font-semibold text-xs flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed transition-colors"
                >
                  {isCreatingAdmin ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Creating Admin...</span>
                    </>
                  ) : (
                    <>
                      <Plus className="w-4 h-4" />
                      <span>Create Admin Account</span>
                    </>
                  )}
                </button>
              </form>
            </div>

            <div className="lg:col-span-7 space-y-3">
              <h2 className="text-base font-bold text-[#0F172A]">Active Admin Accounts</h2>
              {adminAccounts.map((acc) => {
                const delKey = `del_adm_${acc.id}`;
                const isBusy = busyActionId === delKey;
                return (
                  <div
                    key={acc.id}
                    className="p-4 rounded-2xl bg-white border border-[#E2E8F0] flex items-center justify-between gap-3 text-xs"
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-[#0F172A]">{acc.fullName}</span>
                        <span className="font-mono text-[#0F172A] bg-[#EEF3F9] border border-[#E2E8F0] px-2 py-0.5 rounded-md font-semibold">
                          @{acc.username}
                        </span>
                      </div>
                      <div className="text-[#64748B] mt-0.5">
                        {acc.department} · {acc.createdAt}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => runRowAction(delKey, () => deleteAdminAccount(acc.id))}
                      disabled={adminAccounts.length <= 1 || Boolean(busyActionId)}
                      className="h-9 px-3 rounded-xl bg-[#FFF1F2] hover:bg-[#FFE4E6] disabled:opacity-40 text-[#BE123C] border border-[#FECDD3] font-semibold flex items-center gap-1.5 cursor-pointer"
                    >
                      {isBusy ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Trash2 className="w-3.5 h-3.5" />
                      )}
                      <span>{isBusy ? 'Removing...' : 'Remove'}</span>
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB: COUNSELORS MANAGEMENT */}
        {activeTab === 'counselors' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Create Counselor Account Card */}
            <div className="lg:col-span-5 p-6 rounded-2xl bg-white border border-[#E2E8F0] space-y-4 text-xs self-start">
              <div className="space-y-1">
                <h2 className="text-base font-bold text-[#0F172A] flex items-center gap-2">
                  <HeartHandshake className="w-4 h-4 text-[#0284C7]" />
                  <span>Create Counselor Account</span>
                </h2>
                <p className="text-[11px] text-[#64748B] leading-relaxed">
                  Counselors sign in at <span className="font-mono text-[#0F172A]">/counselor</span>{' '}
                  using the credentials created here. Self-registration is disabled on the counselor portal.
                </p>
              </div>

              {counselorCreateError && (
                <div className="p-3 rounded-xl bg-[#FFF1F2] border border-[#FECDD3] text-[#BE123C] font-medium flex items-start gap-2 leading-relaxed">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{counselorCreateError}</span>
                </div>
              )}

              {counselorCreateSuccess && (
                <div className="p-3.5 rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] text-[#047857] space-y-1 leading-relaxed">
                  <div className="font-bold flex items-center gap-1.5">
                    <Check className="w-4 h-4 shrink-0" />
                    <span>Counselor saved to database</span>
                  </div>
                  <div className="text-[11px] text-[#065F46]">
                    <span className="font-semibold">{counselorCreateSuccess.fullName}</span> (
                    <span className="font-mono">{counselorCreateSuccess.email}</span> ·{' '}
                    {counselorCreateSuccess.role}) can now sign in at{' '}
                    <Link href="/counselor" className="underline font-semibold">
                      /counselor
                    </Link>
                    .
                  </div>
                </div>
              )}

              <form onSubmit={handleCreateCounselor} className="space-y-3.5">
                <div>
                  <label className="font-semibold text-[#0F172A] block mb-1">Full Name *</label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    value={newCnsFullName}
                    onChange={(e) => setNewCnsFullName(e.target.value)}
                    placeholder="Dr. Lina Al-Masri"
                    className="w-full h-10 px-3 rounded-xl bg-white border border-[#DCE4EF] text-[#0F172A] focus:outline-none focus:border-[#0284C7]"
                  />
                </div>

                <div>
                  <label className="font-semibold text-[#0F172A] block mb-1">Email Address *</label>
                  <input
                    type="email"
                    required
                    value={newCnsEmail}
                    onChange={(e) => setNewCnsEmail(e.target.value)}
                    placeholder="counselor@asu.edu.jo"
                    className="w-full h-10 px-3 rounded-xl bg-white border border-[#DCE4EF] text-[#0F172A] focus:outline-none focus:border-[#0284C7]"
                  />
                </div>

                <div>
                  <label className="font-semibold text-[#0F172A] block mb-1">
                    Password *{' '}
                    <span className="font-normal text-[#64748B]">
                      (8+ chars, upper, lower, number)
                    </span>
                  </label>
                  <div className="relative">
                    <input
                      type={showNewCnsPassword ? 'text' : 'password'}
                      required
                      minLength={8}
                      value={newCnsPassword}
                      onChange={(e) => setNewCnsPassword(e.target.value)}
                      placeholder="Strong password"
                      className="w-full h-10 pl-3 pr-10 rounded-xl bg-white border border-[#DCE4EF] text-[#0F172A] focus:outline-none focus:border-[#0284C7]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewCnsPassword((prev) => !prev)}
                      aria-label={showNewCnsPassword ? 'Hide password' : 'Show password'}
                      className="w-10 h-10 flex items-center justify-center absolute right-0 top-0 text-[#64748B] hover:text-[#0F172A] cursor-pointer"
                    >
                      {showNewCnsPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="font-semibold text-[#0F172A] block mb-1">Role</label>
                    <select
                      value={newCnsRole}
                      onChange={(e) =>
                        setNewCnsRole(e.target.value as 'counselor' | 'supervisor')
                      }
                      className="w-full h-10 px-2.5 rounded-xl bg-white border border-[#DCE4EF] text-[#0F172A] focus:outline-none focus:border-[#0284C7]"
                    >
                      <option value="counselor">Counselor</option>
                      <option value="supervisor">Supervisor</option>
                    </select>
                  </div>
                  <div>
                    <label className="font-semibold text-[#0F172A] block mb-1">Display Title</label>
                    <input
                      type="text"
                      required
                      value={newCnsTitle}
                      onChange={(e) => setNewCnsTitle(e.target.value)}
                      placeholder="University Counselor"
                      className="w-full h-10 px-3 rounded-xl bg-white border border-[#DCE4EF] text-[#0F172A] focus:outline-none focus:border-[#0284C7]"
                    />
                  </div>
                </div>

                <div>
                  <label className="font-semibold text-[#0F172A] block mb-1">Specialization</label>
                  <input
                    type="text"
                    required
                    value={newCnsSpec}
                    onChange={(e) => setNewCnsSpec(e.target.value)}
                    placeholder="Student Wellness & Academic Support"
                    className="w-full h-10 px-3 rounded-xl bg-white border border-[#DCE4EF] text-[#0F172A] focus:outline-none focus:border-[#0284C7]"
                  />
                </div>

                <div>
                  <label className="font-semibold text-[#0F172A] block mb-1">Office Location</label>
                  <input
                    type="text"
                    value={newCnsOffice}
                    onChange={(e) => setNewCnsOffice(e.target.value)}
                    placeholder="Building 10 — Deanship of Student Affairs"
                    className="w-full h-10 px-3 rounded-xl bg-white border border-[#DCE4EF] text-[#0F172A] focus:outline-none focus:border-[#0284C7]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={isCreatingCounselor}
                  className="w-full h-11 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] text-white font-semibold text-xs flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed transition-colors"
                >
                  {isCreatingCounselor ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Creating Counselor...</span>
                    </>
                  ) : (
                    <>
                      <Plus className="w-4 h-4" />
                      <span>Create Counselor Account</span>
                    </>
                  )}
                </button>
              </form>
            </div>

            {/* Counselors Directory */}
            <div className="lg:col-span-7 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <h2 className="text-base font-bold text-[#0F172A]">
                  Counselor Accounts ({filteredCounselors.length})
                </h2>
                <div className="flex items-center gap-2 w-full sm:w-auto">
                  <div className="relative flex-1 sm:w-64">
                    <Search className="w-4 h-4 text-[#64748B] absolute top-3 left-3.5" />
                    <input
                      type="text"
                      value={counselorSearch}
                      onChange={(e) => setCounselorSearch(e.target.value)}
                      placeholder="Search name, email, office..."
                      className="w-full h-10 pl-10 pr-3 rounded-xl bg-white border border-[#DCE4EF] text-xs text-[#0F172A] focus:outline-none focus:border-[#0284C7]"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleRefreshCounselors}
                    disabled={isRefreshingCounselors}
                    aria-label="Refresh counselor list"
                    className="h-10 w-10 rounded-xl bg-white hover:bg-[#EEF3F9] border border-[#DCE4EF] text-[#475569] flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw
                      className={`w-4 h-4 ${isRefreshingCounselors ? 'animate-spin' : ''}`}
                    />
                  </button>
                </div>
              </div>

              {counselorsError && (
                <div className="p-4 rounded-2xl bg-[#FFF1F2] border border-[#FECDD3] text-xs text-[#BE123C] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-start gap-2 leading-relaxed">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{counselorsError}</span>
                  </div>
                  <button
                    type="button"
                    onClick={handleRefreshCounselors}
                    className="h-8 px-3 rounded-lg bg-white border border-[#FECDD3] text-[#BE123C] font-semibold shrink-0 cursor-pointer hover:bg-[#FFE4E6]"
                  >
                    Retry
                  </button>
                </div>
              )}

              {isLoadingCounselors && counselorAccounts.length === 0 ? (
                <div className="p-10 rounded-2xl bg-white border border-[#E2E8F0] text-center text-xs text-[#64748B] flex items-center justify-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin text-[#0284C7]" />
                  <span>Loading counselor accounts from database...</span>
                </div>
              ) : filteredCounselors.length === 0 ? (
                <div className="p-10 rounded-2xl bg-white border border-[#E2E8F0] text-center text-xs text-[#64748B]">
                  {counselorAccounts.length === 0
                    ? 'No counselor accounts created yet. Create the first counselor account using the form.'
                    : 'No counselors match your search.'}
                </div>
              ) : (
                filteredCounselors.map((c) => {
                  const toggleKey = `tog_cns_${c.id}`;
                  const delKey = `del_cns_${c.id}`;
                  const isToggling = busyActionId === toggleKey;
                  const isDeleting = busyActionId === delKey;
                  return (
                    <div
                      key={c.id}
                      className="p-4 sm:p-5 rounded-2xl bg-white border border-[#E2E8F0] flex flex-col sm:flex-row sm:items-start justify-between gap-4 text-xs"
                    >
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-bold text-[#0F172A] break-words">
                            {c.fullName}
                          </span>
                          <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-md bg-[#EEF3F9] text-[#0F172A] border border-[#DCE4EF]">
                            {c.role === 'supervisor' ? 'Supervisor' : 'Counselor'}
                          </span>
                          <span
                            className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-md border ${
                              c.isActive
                                ? 'bg-[#ECFDF5] text-[#047857] border-[#A7F3D0]'
                                : 'bg-[#FFF1F2] text-[#BE123C] border-[#FECDD3]'
                            }`}
                          >
                            {c.isActive ? 'Active' : 'Disabled'}
                          </span>
                        </div>
                        <div className="font-mono text-[11px] text-[#0284C7] break-all">
                          {c.email}
                        </div>
                        <div className="text-[#475569] leading-relaxed">
                          <span className="font-semibold text-[#0F172A]">{c.displayTitle}</span>
                          {' · '}
                          <span>{c.specialization}</span>
                        </div>
                        <div className="text-[11px] text-[#64748B] break-words">
                          {c.officeLocation}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => openEditCounselor(c)}
                          disabled={Boolean(busyActionId)}
                          className="h-9 px-3 rounded-xl bg-[#F7F9FC] hover:bg-[#EEF3F9] border border-[#DCE4EF] text-[#0F172A] font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          <Edit2 className="w-3.5 h-3.5 text-[#0284C7]" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            runRowAction(toggleKey, async () => {
                              await updateCounselorAccountAdmin(c.id, { isActive: !c.isActive });
                            })
                          }
                          disabled={Boolean(busyActionId)}
                          className={`h-9 px-3 rounded-xl border font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50 ${
                            c.isActive
                              ? 'bg-[#FFFBEB] hover:bg-[#FEF3C7] text-[#B45309] border-[#FDE68A]'
                              : 'bg-[#ECFDF5] hover:bg-[#D1FAE5] text-[#047857] border-[#A7F3D0]'
                          }`}
                        >
                          {isToggling ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : c.isActive ? (
                            <UserX className="w-3.5 h-3.5" />
                          ) : (
                            <UserCheck className="w-3.5 h-3.5" />
                          )}
                          <span>{c.isActive ? 'Disable' : 'Activate'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            runRowAction(delKey, async () => {
                              await deleteCounselorAccountAdmin(c.id);
                            })
                          }
                          disabled={Boolean(busyActionId)}
                          className="h-9 px-3 rounded-xl bg-[#FFF1F2] hover:bg-[#FFE4E6] text-[#BE123C] border border-[#FECDD3] font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          {isDeleting ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Trash2 className="w-3.5 h-3.5" />
                          )}
                          <span>{isDeleting ? 'Removing...' : 'Delete'}</span>
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* TAB 3: COMMUNITY EVENTS MODERATION */}
        {activeTab === 'events' && (
          <div className="space-y-3">
            <h2 className="text-base font-bold text-[#0F172A]">
              Community Events Review & Publishing
            </h2>
            {events.length === 0 ? (
              <div className="p-10 rounded-2xl bg-white border border-[#E2E8F0] text-center text-xs text-[#64748B]">
                No community events submitted yet.
              </div>
            ) : (
              events.map((evt: CommunityEvent) => {
                const appKey = `app_evt_${evt.eventId}`;
                const rejKey = `rej_evt_${evt.eventId}`;
                const delKey = `del_evt_${evt.eventId}`;
                return (
                  <div
                    key={evt.eventId}
                    className="p-5 rounded-2xl bg-white border border-[#E2E8F0] flex flex-col md:flex-row md:items-center justify-between gap-4 text-xs"
                  >
                    <div className="space-y-1.5 max-w-2xl">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-[#0F172A] text-sm">{evt.title}</span>
                        <span
                          className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-md border ${
                            evt.status === 'approved'
                              ? 'bg-[#ECFDF5] text-[#047857] border-[#A7F3D0]'
                              : evt.status === 'rejected'
                              ? 'bg-[#FFF1F2] text-[#BE123C] border-[#FECDD3]'
                              : 'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]'
                          }`}
                        >
                          {evt.status === 'approved'
                            ? 'Published'
                            : evt.status === 'pending'
                            ? 'Pending'
                            : 'Rejected'}
                        </span>
                      </div>
                      <p className="text-[#475569] leading-relaxed">{evt.description}</p>
                      <div className="text-[#64748B]">
                        {evt.eventDate} ({evt.startTime} - {evt.endTime}) · {evt.location} · {evt.organizer}
                      </div>
                      <div className="text-[#0F172A] font-semibold">Contact: {evt.contactInfo}</div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {evt.status !== 'approved' && (
                        <button
                          type="button"
                          onClick={() => runRowAction(appKey, () => approveEvent(evt.eventId))}
                          disabled={Boolean(busyActionId)}
                          className="h-10 px-4 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] text-white font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          {busyActionId === appKey ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <Check className="w-4 h-4" />
                          )}
                          <span>{busyActionId === appKey ? 'Publishing...' : 'Publish'}</span>
                        </button>
                      )}
                      {evt.status === 'pending' && (
                        <button
                          type="button"
                          onClick={() => runRowAction(rejKey, () => rejectEvent(evt.eventId))}
                          disabled={Boolean(busyActionId)}
                          className="h-10 px-4 rounded-xl bg-[#FFFBEB] hover:bg-[#F59E0B]/20 text-[#B45309] border border-[#FDE68A] font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          {busyActionId === rejKey ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <X className="w-4 h-4" />
                          )}
                          <span>Reject</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => runRowAction(delKey, () => deleteEvent(evt.eventId))}
                        disabled={Boolean(busyActionId)}
                        className="h-10 px-3.5 rounded-xl bg-[#FFF1F2] hover:bg-[#FFE4E6] text-[#BE123C] border border-[#FECDD3] font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                      >
                        {busyActionId === delKey ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <Trash2 className="w-4 h-4" />
                        )}
                        <span>Delete</span>
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}

        {/* TAB 4: PROBLEM REPORTS */}
        {activeTab === 'reports' && (
          <div className="space-y-4">
            <h2 className="text-base font-bold text-[#0F172A]">Student Problem Reports</h2>
            {campusIncidents.length === 0 ? (
              <div className="p-10 rounded-2xl bg-white border border-[#E2E8F0] text-center text-xs text-[#64748B]">
                No problem reports at the moment.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {campusIncidents.map((inc: CampusIncident) => {
                  const delKey = `del_inc_${inc.incidentId}`;
                  const statusKey = `sts_inc_${inc.incidentId}`;
                  const isBusyDel = busyActionId === delKey;
                  return (
                    <div
                      key={inc.incidentId}
                      className="p-5 rounded-2xl bg-white border border-[#E2E8F0] space-y-3 text-xs"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span className="font-mono text-[10px] text-[#475569] font-bold">
                            #{inc.incidentId} · {inc.priority}
                          </span>
                          <h3 className="text-sm font-bold text-[#0F172A] mt-0.5">{inc.title}</h3>
                        </div>
                        <select
                          value={inc.status}
                          disabled={Boolean(busyActionId)}
                          onChange={(e) =>
                            runRowAction(statusKey, () =>
                              updateIncidentStatus(inc.incidentId, e.target.value as IncidentStatus)
                            )
                          }
                          className="h-9 px-2.5 rounded-lg bg-[#F7F9FC] border border-[#DCE4EF] text-[11px] font-semibold text-[#0F172A] disabled:opacity-50"
                        >
                          <option value="Submitted">Submitted</option>
                          <option value="Under Review">Under Review</option>
                          <option value="In Progress">In Progress</option>
                          <option value="Resolved">Resolved</option>
                        </select>
                      </div>

                      {inc.imageUrl && (
                        <div className="relative h-44 w-full rounded-xl overflow-hidden border border-[#E2E8F0] bg-[#F7F9FC]">
                          <Image
                            src={inc.imageUrl}
                            alt={inc.title}
                            fill
                            className="object-cover"
                            referrerPolicy="no-referrer"
                          />
                        </div>
                      )}

                      <p className="text-[#475569] leading-relaxed">{inc.description}</p>

                      <div className="p-3 rounded-xl bg-[#F7F9FC] border border-[#E2E8F0] space-y-1 text-[11px]">
                        <div className="text-[#0F172A] font-semibold">
                          {inc.building} · {inc.floor} · {inc.room}
                        </div>
                        <div className="text-[#64748B]">
                          Reporter: {inc.studentName} · {inc.submittedAt}
                        </div>
                      </div>

                      <div className="pt-2 border-t border-[#E2E8F0] flex justify-end">
                        <button
                          type="button"
                          onClick={() => runRowAction(delKey, () => deleteCampusIncident(inc.incidentId))}
                          disabled={Boolean(busyActionId)}
                          className="h-9 px-4 rounded-xl bg-[#ECFDF5] hover:bg-[#ECFDF5] border border-[#A7F3D0] text-[#047857] font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          {isBusyDel ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <Check className="w-4 h-4" />
                          )}
                          <span>{isBusyDel ? 'Removing...' : 'Mark Solved & Remove'}</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 5: ANNOUNCEMENTS */}
        {activeTab === 'announcements' && (
          <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
            <div className="md:col-span-5 p-6 rounded-2xl bg-white border border-[#E2E8F0] space-y-4 text-xs">
              <h3 className="text-base font-bold text-[#0F172A]">Publish Official Announcement</h3>
              <form onSubmit={handleCreateAnnouncement} className="space-y-3.5">
                <div>
                  <label className="font-semibold text-[#0F172A] block mb-1">Title</label>
                  <input
                    type="text"
                    required
                    value={ancTitle}
                    onChange={(e) => setAncTitle(e.target.value)}
                    placeholder="Announcement headline"
                    className="w-full h-10 px-3 rounded-xl bg-white border border-[#DCE4EF] text-[#0F172A] focus:outline-none focus:border-[#0284C7]"
                  />
                </div>
                <div>
                  <label className="font-semibold text-[#0F172A] block mb-1">Category</label>
                  <select
                    value={ancCategory}
                    onChange={(e) => setAncCategory(e.target.value as Announcement['category'])}
                    className="w-full h-10 px-3 rounded-xl bg-white border border-[#DCE4EF] text-[#0F172A] focus:outline-none focus:border-[#0284C7]"
                  >
                    <option value="Academic">Academic</option>
                    <option value="Registration">Registration</option>
                    <option value="Campus">Campus</option>
                    <option value="Important">Important</option>
                  </select>
                </div>
                <div>
                  <label className="font-semibold text-[#0F172A] block mb-1">Content</label>
                  <textarea
                    required
                    rows={4}
                    value={ancContent}
                    onChange={(e) => setAncContent(e.target.value)}
                    placeholder="Write official university update..."
                    className="w-full p-3 rounded-xl bg-white border border-[#DCE4EF] text-[#0F172A] focus:outline-none focus:border-[#0284C7]"
                  />
                </div>
                <button
                  type="submit"
                  disabled={isPublishingAnc}
                  className="w-full h-11 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] text-white font-semibold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed transition-colors"
                >
                  {isPublishingAnc ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Publishing...</span>
                    </>
                  ) : (
                    <span>Publish Announcement</span>
                  )}
                </button>
              </form>
            </div>

            <div className="md:col-span-7 space-y-3">
              {announcements.map((anc: Announcement) => {
                const delKey = `del_anc_${anc.announcementId}`;
                return (
                  <div
                    key={anc.announcementId}
                    className="p-4 sm:p-5 rounded-2xl bg-white border border-[#E2E8F0] space-y-1.5 text-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="space-y-1">
                        <span className="inline-block text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-[#EEF3F9] text-[#0F172A]">
                          {anc.category}
                        </span>
                        <div className="font-bold text-[#0F172A] text-sm">{anc.title}</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => runRowAction(delKey, () => deleteAnnouncement(anc.announcementId))}
                        disabled={Boolean(busyActionId)}
                        className="p-2 rounded-lg hover:bg-[#FFF1F2] text-[#64748B] hover:text-[#BE123C] cursor-pointer disabled:opacity-50"
                      >
                        {busyActionId === delKey ? (
                          <Loader2 className="w-4 h-4 animate-spin text-[#BE123C]" />
                        ) : (
                          <Trash2 className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                    <p className="text-[#475569] leading-relaxed">{anc.content}</p>
                    <div className="text-[11px] text-[#64748B] pt-1">
                      {anc.author} · {anc.publishDate}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* EDIT STUDENT MODAL */}
      {editingStudent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0D1628]/45 backdrop-blur-xs">
          <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl bg-white border border-[#E2E8F0] p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between pb-3 border-b border-[#E2E8F0]">
              <h3 className="text-base font-bold text-[#0F172A]">Edit Student Details</h3>
              <button
                type="button"
                disabled={isSavingStudent}
                onClick={() => setEditingStudent(null)}
                className="p-2 rounded-lg hover:bg-[#E6EEF8] text-[#64748B] cursor-pointer disabled:opacity-40"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveStudent} className="space-y-3.5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-[#0F172A] block mb-1">Full Name</label>
                  <input
                    type="text"
                    required
                    value={editFullName}
                    onChange={(e) => setEditFullName(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl bg-white border border-[#DCE4EF] text-[#0F172A] focus:outline-none focus:border-[#0284C7]"
                  />
                </div>
                <div>
                  <label className="font-semibold text-[#0F172A] block mb-1">University ID</label>
                  <input
                    type="text"
                    required
                    value={editUniversityId}
                    onChange={(e) => setEditUniversityId(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl bg-white border border-[#DCE4EF] text-[#0F172A] font-mono focus:outline-none focus:border-[#0284C7]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-[#0F172A] block mb-1">Email</label>
                  <input
                    type="email"
                    required
                    value={editEmail}
                    onChange={(e) => setEditEmail(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl bg-white border border-[#DCE4EF] text-[#0F172A] focus:outline-none focus:border-[#0284C7]"
                  />
                </div>
                <div>
                  <label className="font-semibold text-[#0F172A] block mb-1">Phone</label>
                  <input
                    type="text"
                    value={editPhone}
                    onChange={(e) => setEditPhone(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl bg-white border border-[#DCE4EF] text-[#0F172A] focus:outline-none focus:border-[#0284C7]"
                  />
                </div>
              </div>

              <div>
                <label className="font-semibold text-[#0F172A] block mb-1">Faculty</label>
                <select
                  value={editFaculty}
                  onChange={(e) => setEditFaculty(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl bg-white border border-[#DCE4EF] text-[#0F172A] focus:outline-none focus:border-[#0284C7]"
                >
                  {ASU_BUILDINGS.filter((b) => b.category === 'academic').map((b) => (
                    <option key={b.code} value={b.nameEn}>
                      {b.nameEn}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="font-semibold text-[#0F172A] block mb-1">Major</label>
                  <input
                    type="text"
                    required
                    value={editMajor}
                    onChange={(e) => setEditMajor(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl bg-white border border-[#DCE4EF] text-[#0F172A] focus:outline-none focus:border-[#0284C7]"
                  />
                </div>
                <div>
                  <label className="font-semibold text-[#0F172A] block mb-1">Year</label>
                  <input
                    type="number"
                    min={1}
                    max={6}
                    value={editYear}
                    onChange={(e) => setEditYear(Number(e.target.value))}
                    className="w-full h-10 px-3 rounded-xl bg-white border border-[#DCE4EF] text-[#0F172A] focus:outline-none focus:border-[#0284C7]"
                  />
                </div>
                <div>
                  <label className="font-semibold text-[#0F172A] block mb-1">Status</label>
                  <select
                    value={editStatus}
                    onChange={(e) => setEditStatus(e.target.value as 'active' | 'suspended')}
                    className="w-full h-10 px-2.5 rounded-xl bg-white border border-[#DCE4EF] text-[#0F172A] focus:outline-none focus:border-[#0284C7]"
                  >
                    <option value="active">Active</option>
                    <option value="suspended">Suspended</option>
                  </select>
                </div>
              </div>

              <div className="pt-3 border-t border-[#E2E8F0] flex justify-end gap-2">
                <button
                  type="button"
                  disabled={isSavingStudent}
                  onClick={() => setEditingStudent(null)}
                  className="h-10 px-4 rounded-xl bg-[#F7F9FC] hover:bg-[#E6EEF8] border border-[#E2E8F0] text-[#475569] font-semibold cursor-pointer disabled:opacity-40"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingStudent}
                  className="h-10 px-5 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] text-white font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  {isSavingStudent ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Saving...</span>
                    </>
                  ) : (
                    <span>Save Student</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* EDIT COUNSELOR MODAL */}
      {editingCounselor && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0D1628]/45 backdrop-blur-xs">
          <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl bg-white border border-[#E2E8F0] p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between pb-3 border-b border-[#E2E8F0]">
              <h3 className="text-base font-bold text-[#0F172A] flex items-center gap-2">
                <HeartHandshake className="w-4 h-4 text-[#0284C7]" />
                <span>Edit Counselor Account</span>
              </h3>
              <button
                type="button"
                disabled={isSavingCounselor}
                onClick={() => setEditingCounselor(null)}
                className="p-2 rounded-lg hover:bg-[#E6EEF8] text-[#64748B] cursor-pointer disabled:opacity-40"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {counselorEditError && (
              <div className="p-3 rounded-xl bg-[#FFF1F2] border border-[#FECDD3] text-[#BE123C] text-xs font-medium flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{counselorEditError}</span>
              </div>
            )}

            <form onSubmit={handleSaveCounselor} className="space-y-3.5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-[#0F172A] block mb-1">Full Name *</label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    value={editCnsFullName}
                    onChange={(e) => setEditCnsFullName(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl bg-white border border-[#DCE4EF] text-[#0F172A] focus:outline-none focus:border-[#0284C7]"
                  />
                </div>
                <div>
                  <label className="font-semibold text-[#0F172A] block mb-1">Email *</label>
                  <input
                    type="email"
                    required
                    value={editCnsEmail}
                    onChange={(e) => setEditCnsEmail(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl bg-white border border-[#DCE4EF] text-[#0F172A] focus:outline-none focus:border-[#0284C7]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-[#0F172A] block mb-1">Role</label>
                  <select
                    value={editCnsRole}
                    onChange={(e) =>
                      setEditCnsRole(e.target.value as 'counselor' | 'supervisor')
                    }
                    className="w-full h-10 px-2.5 rounded-xl bg-white border border-[#DCE4EF] text-[#0F172A] focus:outline-none focus:border-[#0284C7]"
                  >
                    <option value="counselor">Counselor</option>
                    <option value="supervisor">Supervisor</option>
                  </select>
                </div>
                <div>
                  <label className="font-semibold text-[#0F172A] block mb-1">Account Status</label>
                  <select
                    value={editCnsActive ? 'active' : 'disabled'}
                    onChange={(e) => setEditCnsActive(e.target.value === 'active')}
                    className="w-full h-10 px-2.5 rounded-xl bg-white border border-[#DCE4EF] text-[#0F172A] focus:outline-none focus:border-[#0284C7]"
                  >
                    <option value="active">Active (Can Sign In)</option>
                    <option value="disabled">Disabled (Blocked)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-[#0F172A] block mb-1">Display Title</label>
                  <input
                    type="text"
                    required
                    value={editCnsTitle}
                    onChange={(e) => setEditCnsTitle(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl bg-white border border-[#DCE4EF] text-[#0F172A] focus:outline-none focus:border-[#0284C7]"
                  />
                </div>
                <div>
                  <label className="font-semibold text-[#0F172A] block mb-1">Specialization</label>
                  <input
                    type="text"
                    required
                    value={editCnsSpec}
                    onChange={(e) => setEditCnsSpec(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl bg-white border border-[#DCE4EF] text-[#0F172A] focus:outline-none focus:border-[#0284C7]"
                  />
                </div>
              </div>

              <div>
                <label className="font-semibold text-[#0F172A] block mb-1">Office Location</label>
                <input
                  type="text"
                  value={editCnsOffice}
                  onChange={(e) => setEditCnsOffice(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl bg-white border border-[#DCE4EF] text-[#0F172A] focus:outline-none focus:border-[#0284C7]"
                />
              </div>

              <div className="pt-2 border-t border-[#E2E8F0]">
                <label className="font-semibold text-[#0F172A] flex items-center gap-1.5 mb-1">
                  <KeyRound className="w-3.5 h-3.5 text-[#0284C7]" />
                  <span>Reset Password (Optional)</span>
                </label>
                <p className="text-[11px] text-[#64748B] mb-1.5">
                  Leave blank to keep the current password. New passwords require 8+ chars with uppercase, lowercase, and a number.
                </p>
                <div className="relative">
                  <input
                    type={showEditCnsPassword ? 'text' : 'password'}
                    value={editCnsNewPassword}
                    onChange={(e) => setEditCnsNewPassword(e.target.value)}
                    placeholder="Enter new password (optional)"
                    className="w-full h-10 pl-3 pr-10 rounded-xl bg-white border border-[#DCE4EF] text-[#0F172A] focus:outline-none focus:border-[#0284C7]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowEditCnsPassword((prev) => !prev)}
                    aria-label={showEditCnsPassword ? 'Hide password' : 'Show password'}
                    className="w-10 h-10 flex items-center justify-center absolute right-0 top-0 text-[#64748B] hover:text-[#0F172A] cursor-pointer"
                  >
                    {showEditCnsPassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              <div className="pt-3 border-t border-[#E2E8F0] flex justify-end gap-2">
                <button
                  type="button"
                  disabled={isSavingCounselor}
                  onClick={() => setEditingCounselor(null)}
                  className="h-10 px-4 rounded-xl bg-[#F7F9FC] hover:bg-[#E6EEF8] border border-[#E2E8F0] text-[#475569] font-semibold cursor-pointer disabled:opacity-40"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingCounselor}
                  className="h-10 px-5 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] text-white font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  {isSavingCounselor ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Saving...</span>
                    </>
                  ) : (
                    <span>Save Counselor</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
