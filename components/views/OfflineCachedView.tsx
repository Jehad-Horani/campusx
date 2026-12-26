'use client';

import React from 'react';
import { useStore } from '@/lib/store';
import { decodeAsuClassroom, formatTime12h } from '@/lib/asu-campus';
import { WifiOff, Clock, MapPin, User, BookOpen, Calendar } from 'lucide-react';

export function OfflineCachedView() {
  const { student, courses, schedule, lastSyncTime } = useStore();
  const lectureItems = schedule.filter((s) => s.type === 'class');

  return (
    <div dir="ltr" className="min-h-screen bg-[#F7F9FC] text-[#0F172A] flex flex-col">
      {/* Top Offline Status Bar */}
      <div className="w-full bg-[#FFFBEB] border-b border-[#FDE68A] px-4 py-3">
        <div className="max-w-4xl mx-auto flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2.5 text-[#B45309]">
            <WifiOff className="w-4 h-4 text-[#B45309]" />
            <span className="font-bold">
              Offline Mode Active — Showing Cached Academic Data
            </span>
          </div>
          <span className="text-[11px] font-mono text-[#B45309]">
            Last sync: {lastSyncTime}
          </span>
        </div>
      </div>

      <main className="flex-1 max-w-4xl w-full mx-auto p-4 sm:p-8 space-y-8">
        {/* Student Cached Band (Midnight signature) */}
        <section className="p-6 rounded-2xl bg-[#0D1628] text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-xl bg-[#38BDF8]/15 border border-[#38BDF8]/30 text-[#38BDF8] flex items-center justify-center text-lg font-bold shrink-0">
              {student.fullName.charAt(0)}
            </div>
            <div>
              <h1 className="text-lg font-extrabold text-white">{student.fullName}</h1>
              <div className="text-xs text-[#38BDF8] font-mono">
                {student.universityId} · {student.major}
              </div>
              <div className="text-[11px] text-[#94A3B8] mt-0.5">{student.faculty}</div>
            </div>
          </div>

          <div className="px-3 py-1.5 rounded-xl bg-white/10 border border-white/15 text-xs text-white flex items-center gap-1.5 self-start sm:self-center">
            <User className="w-3.5 h-3.5 text-[#38BDF8]" />
            <span>Academic Year {student.academicYear}</span>
          </div>
        </section>

        {/* Cached Courses & Classrooms — Open Timeline List */}
        <section className="space-y-4">
          <h2 className="text-base font-bold text-[#0F172A] flex items-center gap-2 border-b border-[#E2E8F0] pb-3">
            <Calendar className="w-4 h-4 text-[#0284C7]" />
            <span>Cached Semester Lectures & Rooms</span>
          </h2>

          {courses.length === 0 && lectureItems.length === 0 ? (
            <div className="py-12 text-center text-xs text-[#64748B]">
              No cached courses saved on this device yet.
            </div>
          ) : (
            <div className="divide-y divide-[#E2E8F0]">
              {courses.map((c) => {
                const decoded = decodeAsuClassroom(c.classroom);
                return (
                  <div
                    key={c.courseId}
                    className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#EEF3F9]/55 px-3 -mx-3 rounded-xl transition-colors"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2.5 flex-wrap">
                        {c.courseCode && (
                          <span className="font-mono text-[11px] font-bold text-[#0284C7]">
                            {c.courseCode}
                          </span>
                        )}
                        <div className="flex items-center gap-1.5">
                          <BookOpen className="w-3.5 h-3.5 text-[#64748B] shrink-0" />
                          <h3 className="text-sm font-bold text-[#0F172A]">{c.courseName}</h3>
                        </div>
                      </div>
                      <div className="text-xs text-[#475569] flex items-center gap-2">
                        <Clock className="w-3.5 h-3.5 text-[#0284C7] shrink-0" />
                        <span>
                          {c.days.join(' / ')} · {formatTime12h(c.startTime)} -{' '}
                          {formatTime12h(c.endTime)}
                        </span>
                      </div>
                    </div>

                    <div className="text-xs sm:text-end sm:max-w-xs">
                      <div className="font-semibold text-[#0F172A] inline-flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-[#0284C7] shrink-0" />
                        <span>Room {c.classroom}</span>
                      </div>
                      <div className="text-[11px] text-[#64748B] mt-0.5">{decoded.summaryEn}</div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
