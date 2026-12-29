'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import { useStore } from '@/lib/store';
import {
  Mail,
  Phone,
  Save,
  Edit2,
  QrCode,
  LogOut,
  Loader2,
  KeyRound,
} from 'lucide-react';

export function StudentProfileView() {
  const { student, updateStudent, logoutStudent, setActiveView, t } = useStore();

  const [isEditing, setIsEditing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [fullName, setFullName] = useState(student.fullName);
  const [phone, setPhone] = useState(student.phoneNumber);
  const [major, setMajor] = useState(student.major);
  const [faculty, setFaculty] = useState(student.faculty);
  const [academicYear, setAcademicYear] = useState(student.academicYear);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving) return;
    setIsSaving(true);
    try {
      await updateStudent({
        fullName,
        phoneNumber: phone,
        major,
        faculty,
        academicYear,
      });
      setIsEditing(false);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <h2 className="text-2xl font-bold text-[#0F172A] tracking-tight">{t.nav.profile}</h2>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setIsEditing(!isEditing)}
            disabled={isSaving}
            className="h-9 px-3.5 rounded-xl bg-white border border-[#E5EAF1] hover:bg-[#F8FAFC] text-[#0F172A] font-medium text-xs inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 transition-colors"
          >
            <Edit2 className="w-3.5 h-3.5 text-[#0284C7]" />
            <span>{isEditing ? 'Cancel' : 'Edit Profile'}</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveView('settings')}
            className="h-9 px-3.5 rounded-xl bg-white border border-[#E5EAF1] hover:bg-[#F8FAFC] text-[#0F172A] font-medium text-xs inline-flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <KeyRound className="w-3.5 h-3.5 text-[#475569]" />
            <span>Change Password</span>
          </button>

          <button
            type="button"
            onClick={logoutStudent}
            className="h-9 px-3.5 rounded-xl bg-[#FFF1F2] border border-[#FECDD3] hover:bg-[#FFE4E6] text-[#BE123C] font-medium text-xs inline-flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>{t.nav.signOut}</span>
          </button>
        </div>
      </header>

      {/* CampusX Midnight Digital ASU ID Pass */}
      <div className="rounded-2xl bg-[#0F1F38] text-white p-6 sm:p-7">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 mb-5 border-b border-white/10">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl overflow-hidden ring-1 ring-white/20 shrink-0">
              <Image
                src="/assets/aistudio/CampusX_Logo_8K_7deff48f.png"
                alt="CampusX"
                width={80}
                height={80}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
            <span className="text-sm font-bold text-white tracking-tight">CampusX</span>
            <span className="text-xs text-[#94A3B8] border-l border-white/15 pl-3">
              Applied Science Private University
            </span>
          </div>

          <span className="text-xs font-medium text-[#34D399]">Active Student</span>
        </div>

        <div className="flex flex-col sm:flex-row items-center sm:items-start text-center sm:text-start gap-5">
          <div className="w-14 h-14 rounded-2xl bg-white/10 text-[#38BDF8] flex items-center justify-center text-xl font-bold shrink-0">
            {student.fullName.charAt(0)}
          </div>

          <div className="space-y-1 flex-1 min-w-0">
            <h3 className="text-xl font-bold text-white tracking-tight">{student.fullName}</h3>
            <div className="text-xs text-[#38BDF8] font-mono">ID: {student.universityId}</div>
            <div className="text-xs text-[#CBD5E1]">
              {student.major} · {student.faculty}
            </div>
            <div className="text-xs text-[#94A3B8]">Year {student.academicYear}</div>
          </div>

          <div className="p-3 rounded-xl bg-white/[0.06] border border-white/10 shrink-0 text-center space-y-1">
            <QrCode className="w-10 h-10 text-[#E2E8F0] mx-auto" />
            <div className="text-[10px] font-mono text-[#94A3B8]">ASU ID</div>
          </div>
        </div>
      </div>

      {/* Contact Info or Edit Form */}
      <section className="bg-white rounded-2xl border border-[#E5EAF1] p-6">
        {isEditing ? (
          <form onSubmit={handleSave} className="space-y-4 text-xs">
            <h3 className="text-base font-semibold text-[#0F172A]">Edit Profile</h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="font-medium text-[#334155] block mb-1.5">Full Name</label>
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  required
                  className="w-full h-10 px-3.5 rounded-xl bg-[#F8FAFC] border border-[#DCE4EF] text-sm text-[#0F172A] focus:bg-white focus:outline-none focus:border-[#0284C7]"
                />
              </div>
              <div>
                <label className="font-medium text-[#334155] block mb-1.5">Phone Number</label>
                <input
                  type="text"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  required
                  className="w-full h-10 px-3.5 rounded-xl bg-[#F8FAFC] border border-[#DCE4EF] text-sm text-[#0F172A] focus:bg-white focus:outline-none focus:border-[#0284C7]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="font-medium text-[#334155] block mb-1.5">Major</label>
                <input
                  type="text"
                  value={major}
                  onChange={(e) => setMajor(e.target.value)}
                  required
                  className="w-full h-10 px-3.5 rounded-xl bg-[#F8FAFC] border border-[#DCE4EF] text-[#0F172A] focus:bg-white focus:outline-none focus:border-[#0284C7]"
                />
              </div>
              <div>
                <label className="font-medium text-[#334155] block mb-1.5">Faculty</label>
                <input
                  type="text"
                  value={faculty}
                  onChange={(e) => setFaculty(e.target.value)}
                  required
                  className="w-full h-10 px-3.5 rounded-xl bg-[#F8FAFC] border border-[#DCE4EF] text-[#0F172A] focus:bg-white focus:outline-none focus:border-[#0284C7]"
                />
              </div>
              <div>
                <label className="font-medium text-[#334155] block mb-1.5">Year</label>
                <select
                  value={academicYear}
                  onChange={(e) => setAcademicYear(Number(e.target.value))}
                  className="w-full h-10 px-3.5 rounded-xl bg-[#F8FAFC] border border-[#DCE4EF] text-[#0F172A] focus:bg-white focus:outline-none focus:border-[#0284C7]"
                >
                  {[1, 2, 3, 4, 5, 6].map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="pt-3 border-t border-[#EEF2F6] flex justify-end gap-2">
              <button
                type="button"
                disabled={isSaving}
                onClick={() => setIsEditing(false)}
                className="h-10 px-4 rounded-xl bg-[#F4F6F9] hover:bg-[#E9EEF5] text-[#475569] font-medium cursor-pointer disabled:opacity-40"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSaving}
                className="h-10 px-5 rounded-xl bg-[#0F1F38] hover:bg-[#192F52] text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60 transition-colors"
              >
                {isSaving ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Saving...</span>
                  </>
                ) : (
                  <>
                    <Save className="w-3.5 h-3.5" />
                    <span>Save Changes</span>
                  </>
                )}
              </button>
            </div>
          </form>
        ) : (
          <div className="space-y-4">
            <h3 className="text-base font-semibold text-[#0F172A]">Contact Details</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-[#EEF2F6]">
              <div className="py-3 sm:pr-6 space-y-1">
                <span className="text-xs text-[#64748B] flex items-center gap-1.5">
                  <Mail className="w-3.5 h-3.5 text-[#0284C7]" />
                  University Email
                </span>
                <div className="font-mono text-[#0F172A] font-medium text-sm break-all">
                  {student.email}
                </div>
              </div>
              <div className="py-3 sm:pl-6 space-y-1">
                <span className="text-xs text-[#64748B] flex items-center gap-1.5">
                  <Phone className="w-3.5 h-3.5 text-[#0284C7]" />
                  Phone Number
                </span>
                <div className="font-mono text-[#0F172A] font-medium text-sm">
                  {student.phoneNumber || 'Not provided'}
                </div>
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
