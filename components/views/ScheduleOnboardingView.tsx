'use client';

import React, { useMemo, useState } from 'react';
import { useStore } from '@/lib/store';
import { Course } from '@/types/campusx';
import {
  decodeAsuClassroom,
  findCourseTimeConflict,
  findFirstAvailableSlot,
  formatTime12h,
  getBlockedIntervalsForDays,
  getEndTimeSlots,
  getStartTimeSlots,
  normalizeTimeHHMM,
  parseTimeToMinutes,
} from '@/lib/asu-campus';
import {
  Calendar,
  Plus,
  Trash2,
  MapPin,
  Clock,
  BookOpen,
  CheckCircle2,
  LogOut,
  Loader2,
  AlertTriangle,
  Lock,
  Pencil,
  X,
  Bell,
} from 'lucide-react';
import { SchedulePhotoImporter } from '@/components/SchedulePhotoImporter';

const DAYS_LIST = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu'];

function pickBestEndTime(
  start: string,
  preferredEnd: string,
  targetDays: string[],
  otherCourses: Course[]
): string {
  const endSlots = getEndTimeSlots(start, targetDays, otherCourses).filter((s) => !s.disabled);
  if (endSlots.length === 0) return '';
  const normPreferred = normalizeTimeHHMM(preferredEnd);
  if (endSlots.some((s) => s.value === normPreferred)) return normPreferred;
  const startMins = parseTimeToMinutes(start);
  const hourSlot = endSlots.find((s) => s.minutes === startMins + 60);
  if (hourSlot) return hourSlot.value;
  return endSlots[0].value;
}

export function ScheduleOnboardingView() {
  const {
    student,
    completeOnboarding,
    logoutStudent,
    showToast,
    notifications,
    setIsNotificationDrawerOpen,
  } = useStore();
  const unreadCount = notifications.filter((n) => !n.isRead).length;

  const [draftCourses, setDraftCourses] = useState<Course[]>([]);
  const [editingDraftId, setEditingDraftId] = useState<string | null>(null);
  const [courseName, setCourseName] = useState('');
  const [classroom, setClassroom] = useState('');
  const [days, setDays] = useState<string[]>(['Sun', 'Tue', 'Thu']);
  const [startTime, setStartTime] = useState('08:00');
  const [endTime, setEndTime] = useState('09:00');
  const [isSaving, setIsSaving] = useState(false);

  const decodedPreview = decodeAsuClassroom(classroom);

  const comparisonCourses = useMemo(
    () => (editingDraftId ? draftCourses.filter((c) => c.courseId !== editingDraftId) : draftCourses),
    [draftCourses, editingDraftId]
  );

  const blockedIntervals = useMemo(
    () => getBlockedIntervalsForDays(days, comparisonCourses),
    [days, comparisonCourses]
  );

  const startTimeSlots = useMemo(
    () => getStartTimeSlots(days, comparisonCourses),
    [days, comparisonCourses]
  );

  const endTimeSlots = useMemo(
    () => getEndTimeSlots(startTime, days, comparisonCourses),
    [startTime, days, comparisonCourses]
  );

  const hasAvailableStartSlot = useMemo(
    () => startTimeSlots.some((s) => !s.disabled),
    [startTimeSlots]
  );

  const hasAvailableEndSlot = useMemo(
    () => endTimeSlots.some((s) => !s.disabled),
    [endTimeSlots]
  );

  const liveTimeError = useMemo(() => {
    if (days.length === 0) {
      return 'Select at least one lecture day.';
    }
    if (!hasAvailableStartSlot) {
      return 'No free time slots remain on the selected days. Choose other days or remove an existing course.';
    }
    const startMins = parseTimeToMinutes(startTime);
    const endMins = parseTimeToMinutes(endTime);
    const conflict = findCourseTimeConflict({ days, startTime, endTime }, comparisonCourses);
    if (conflict) {
      return `Schedule conflict with "${conflict.conflictingCourse}" on ${conflict.overlappingDays.join(', ')} (${conflict.timeRange}). Two lectures cannot be at the same time.`;
    }
    if (!startTime || !endTime || startMins < 0 || endMins <= startMins || !hasAvailableEndSlot) {
      return 'Select an available start and end time.';
    }
    return null;
  }, [days, startTime, endTime, comparisonCourses, hasAvailableStartSlot, hasAvailableEndSlot]);

  const snapTimesForDays = (
    targetDays: string[],
    otherList: Course[],
    currentStart: string,
    currentEnd: string
  ) => {
    if (targetDays.length === 0) return;
    const normStart = normalizeTimeHHMM(currentStart);
    const normEnd = normalizeTimeHHMM(currentEnd);
    const conflict = findCourseTimeConflict(
      { days: targetDays, startTime: normStart, endTime: normEnd },
      otherList
    );
    const startOpt = getStartTimeSlots(targetDays, otherList).find(
      (s) => s.value === normStart && !s.disabled
    );
    const endOpt = getEndTimeSlots(normStart, targetDays, otherList).find(
      (s) => s.value === normEnd && !s.disabled
    );

    if (!conflict && startOpt && endOpt) {
      setStartTime(normStart);
      setEndTime(normEnd);
      return;
    }

    const firstFree = findFirstAvailableSlot(targetDays, otherList, 60);
    if (firstFree) {
      setStartTime(firstFree.startTime);
      setEndTime(firstFree.endTime);
    } else {
      setStartTime('');
      setEndTime('');
    }
  };

  const toggleDay = (dayId: string) => {
    const nextDays = days.includes(dayId)
      ? days.filter((d) => d !== dayId)
      : [...days, dayId];
    setDays(nextDays);
    snapTimesForDays(nextDays, comparisonCourses, startTime, endTime);
  };

  const handleStartTimeChange = (nextStart: string) => {
    setStartTime(nextStart);
    setEndTime(pickBestEndTime(nextStart, endTime, days, comparisonCourses));
  };

  const handleSaveDraft = (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving || !courseName.trim() || !classroom.trim()) return;

    if (liveTimeError) {
      showToast(liveTimeError);
      return;
    }

    const decoded = decodeAsuClassroom(classroom);
    const normStart = normalizeTimeHHMM(startTime);
    const normEnd = normalizeTimeHHMM(endTime);

    let nextDrafts: Course[];
    if (editingDraftId) {
      nextDrafts = draftCourses.map((c) =>
        c.courseId === editingDraftId
          ? {
              ...c,
              courseName: courseName.trim(),
              classroom: classroom.trim(),
              building: decoded.isValid ? decoded.buildingNameEn : 'ASU Campus',
              days,
              startTime: normStart,
              endTime: normEnd,
            }
          : c
      );
      setEditingDraftId(null);
      showToast('Course updated.');
    } else {
      const newCourse: Course = {
        courseId: `crs_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        courseCode: '',
        courseName: courseName.trim(),
        creditHours: 3,
        instructorName: '',
        instructorEmail: '',
        classroom: classroom.trim(),
        building: decoded.isValid ? decoded.buildingNameEn : 'ASU Campus',
        days,
        startTime: normStart,
        endTime: normEnd,
        color: '#142B4A',
        syllabus: '',
      };
      nextDrafts = [...draftCourses, newCourse];
    }

    setDraftCourses(nextDrafts);
    setCourseName('');
    setClassroom('');

    const nextFree = findFirstAvailableSlot(days, nextDrafts, 60);
    if (nextFree) {
      setStartTime(nextFree.startTime);
      setEndTime(nextFree.endTime);
    } else {
      setStartTime('');
      setEndTime('');
    }
  };

  const handleEditDraft = (c: Course) => {
    setEditingDraftId(c.courseId);
    setCourseName(c.courseName);
    setClassroom(c.classroom);
    setDays(c.days.length > 0 ? [...c.days] : ['Sun', 'Tue', 'Thu']);
    setStartTime(normalizeTimeHHMM(c.startTime));
    setEndTime(normalizeTimeHHMM(c.endTime));
  };

  const handleCancelEditDraft = () => {
    setEditingDraftId(null);
    setCourseName('');
    setClassroom('');
    const nextFree = findFirstAvailableSlot(days, draftCourses, 60);
    if (nextFree) {
      setStartTime(nextFree.startTime);
      setEndTime(nextFree.endTime);
    }
  };

  const handleRemoveDraft = (courseId: string) => {
    const nextDrafts = draftCourses.filter((x) => x.courseId !== courseId);
    setDraftCourses(nextDrafts);
    if (editingDraftId === courseId) {
      setEditingDraftId(null);
      setCourseName('');
      setClassroom('');
    }
    if (!startTime || !endTime) {
      const firstFree = findFirstAvailableSlot(days, nextDrafts, 60);
      if (firstFree) {
        setStartTime(firstFree.startTime);
        setEndTime(firstFree.endTime);
      }
    }
  };

  const handleFinish = async () => {
    if (isSaving || draftCourses.length === 0) return;
    setIsSaving(true);
    try {
      await completeOnboarding(draftCourses);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div dir="ltr" className="min-h-screen bg-[#F4F6F9] text-[#0F172A] p-4 sm:p-6 lg:p-10">
      <div className="max-w-5xl mx-auto space-y-6">
        <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h1 className="text-xl sm:text-2xl font-bold text-[#0F172A] tracking-tight flex items-center gap-2">
              <Calendar className="w-5 h-5 text-[#0284C7] shrink-0" />
              <span>Welcome {student.fullName} — Set Up Your Schedule</span>
            </h1>
            <p className="text-sm text-[#64748B]">
              Add your classes and classroom numbers to activate CampusX.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 self-start sm:self-center shrink-0">
            <SchedulePhotoImporter
              compact
              existingCourses={draftCourses}
              onImportCourses={(selected) => {
                const nextList = [...draftCourses];
                let addedCount = 0;
                for (const c of selected) {
                  const conflict = findCourseTimeConflict(c, nextList);
                  if (!conflict) {
                    nextList.push(c);
                    addedCount += 1;
                  }
                }
                setDraftCourses(nextList);
                if (addedCount > 0) {
                  showToast(`Imported ${addedCount} courses from your schedule photo!`, 'success');
                } else {
                  showToast('Selected courses conflicted with existing ones in your list.', 'warning');
                }
              }}
            />
            <button
              type="button"
              onClick={() => setIsNotificationDrawerOpen(true)}
              aria-label="Open notifications"
              className="relative h-10 w-10 rounded-xl bg-white hover:bg-[#F8FAFC] border border-[#E5EAF1] text-[#334155] inline-flex items-center justify-center cursor-pointer transition-colors"
            >
              <Bell className="w-4 h-4 text-[#0284C7]" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[16px] h-[16px] px-1 rounded-full bg-[#0284C7] text-white text-[10px] font-semibold flex items-center justify-center tabular-nums">
                  {unreadCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={logoutStudent}
              className="h-10 px-4 rounded-xl bg-white hover:bg-[#F8FAFC] border border-[#E5EAF1] text-xs font-medium text-[#0F172A] inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <LogOut className="w-3.5 h-3.5 text-[#64748B]" />
              <span>Sign Out</span>
            </button>
          </div>
        </header>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Form Column */}
          <form
            onSubmit={handleSaveDraft}
            className="lg:col-span-6 p-5 sm:p-6 rounded-2xl bg-white border border-[#E2E8F0] space-y-4 text-xs"
          >
            <div className="flex items-center justify-between pb-2 border-b border-[#E2E8F0]">
              <h2 className="text-base font-bold text-[#0F172A] flex items-center gap-2">
                <BookOpen className="w-4 h-4" />
                <span>{editingDraftId ? 'Edit Semester Course' : 'Add Semester Course'}</span>
              </h2>
              {editingDraftId && (
                <button
                  type="button"
                  onClick={handleCancelEditDraft}
                  className="text-[11px] text-[#64748B] hover:text-[#0F172A] flex items-center gap-1 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>Cancel</span>
                </button>
              )}
            </div>

            <div>
              <label className="font-semibold text-[#0F172A] block mb-1">Course Name *</label>
              <input
                type="text"
                required
                value={courseName}
                onChange={(e) => setCourseName(e.target.value)}
                placeholder="e.g. Distributed Systems"
                className="w-full h-11 px-3.5 rounded-xl bg-white border border-[#DCE4EF] text-sm text-[#0F172A] focus:outline-none focus:border-[#0284C7]"
              />
            </div>

            <div>
              <label className="font-semibold text-[#0F172A] block mb-1">Classroom / Hall *</label>
              <input
                type="text"
                required
                value={classroom}
                onChange={(e) => setClassroom(e.target.value)}
                placeholder="7106 / 1B12 / 14203"
                className="w-full h-11 px-3.5 rounded-xl bg-white border border-[#DCE4EF] text-sm text-[#0F172A] font-mono focus:outline-none focus:border-[#0284C7]"
              />
            </div>

            {classroom.trim().length >= 3 && (
              <div
                className={`p-3 rounded-xl border text-[11px] flex items-start gap-2 ${
                  decodedPreview.isValid
                    ? 'bg-[#EEF3F9] border-[#E2E8F0] text-[#0F172A]'
                    : 'bg-[#F7F9FC] border-[#E2E8F0] text-[#64748B]'
                }`}
              >
                <MapPin className="w-4 h-4 text-[#0F172A] shrink-0 mt-0.5" />
                <div>
                  <div className="font-bold">ASU Room Decoder</div>
                  <div>{decodedPreview.summaryEn}</div>
                </div>
              </div>
            )}

            <div>
              <label className="font-semibold text-[#0F172A] block mb-1.5">Lecture Days</label>
              <div className="flex flex-wrap gap-1.5">
                {DAYS_LIST.map((d) => {
                  const active = days.includes(d);
                  return (
                    <button
                      type="button"
                      key={d}
                      onClick={() => toggleDay(d)}
                      className={`px-3.5 py-2 rounded-xl font-semibold transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#0284C7] text-white'
                          : 'bg-[#F7F9FC] text-[#475569] border border-[#E2E8F0] hover:text-[#0F172A]'
                      }`}
                    >
                      {d}
                    </button>
                  );
                })}
              </div>
            </div>

            {blockedIntervals.length > 0 && (
              <div className="p-3 rounded-xl bg-[#FFFBEB] border border-[#FDE68A] space-y-1.5">
                <div className="text-[11px] font-bold text-[#B45309] flex items-center gap-1.5">
                  <Lock className="w-3 h-3 shrink-0" />
                  <span>Booked times locked on selected days:</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {blockedIntervals.map((b, idx) => (
                    <span
                      key={`${b.courseName}-${b.startTime}-${idx}`}
                      className="px-2 py-0.5 rounded-md bg-white border border-[#FDE68A] text-[10px] text-[#B45309] font-mono"
                    >
                      {formatTime12h(b.startTime)}–{formatTime12h(b.endTime)} · {b.courseName}
                    </span>
                  ))}
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="font-semibold text-[#0F172A] block mb-1">Start Time</label>
                <select
                  value={startTime}
                  onChange={(e) => handleStartTimeChange(e.target.value)}
                  required
                  disabled={!hasAvailableStartSlot}
                  className="w-full h-11 px-3 rounded-xl bg-white border border-[#DCE4EF] text-[#0F172A] font-mono focus:outline-none focus:border-[#0284C7] disabled:opacity-50"
                >
                  {!hasAvailableStartSlot && <option value="">No free slots</option>}
                  {startTimeSlots.map((slot) => (
                    <option key={slot.value} value={slot.value} disabled={slot.disabled}>
                      {slot.disabled ? `${slot.label} (Taken · ${slot.blockedBy})` : slot.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="font-semibold text-[#0F172A] block mb-1">End Time</label>
                <select
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                  required
                  disabled={!hasAvailableEndSlot}
                  className="w-full h-11 px-3 rounded-xl bg-white border border-[#DCE4EF] text-[#0F172A] font-mono focus:outline-none focus:border-[#0284C7] disabled:opacity-50"
                >
                  {!hasAvailableEndSlot && <option value="">No free slots</option>}
                  {endTimeSlots.map((slot) => (
                    <option key={slot.value} value={slot.value} disabled={slot.disabled}>
                      {slot.disabled ? `${slot.label} (Blocked · ${slot.blockedBy})` : slot.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {!isSaving && liveTimeError && (
              <div className="p-3 rounded-xl bg-[#FFF1F2] border border-[#FECDD3] text-[#BE123C] text-[11px] font-medium flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{liveTimeError}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={isSaving || Boolean(liveTimeError)}
              className="w-full h-11 rounded-xl bg-[#EEF3F9] hover:bg-[#1E2F4C] border border-[#E2E8F0] text-[#0F172A] font-bold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Plus className="w-4 h-4" />
              <span>{editingDraftId ? 'Save Course Changes' : 'Add Course to List'}</span>
            </button>
          </form>

          {/* Draft Schedule List Column */}
          <div className="lg:col-span-6 p-5 sm:p-6 rounded-2xl bg-white border border-[#E2E8F0] flex flex-col justify-between space-y-5">
            <div className="space-y-3">
              <div className="flex items-center justify-between pb-2 border-b border-[#E2E8F0]">
                <h2 className="text-base font-bold text-[#0F172A]">
                  Added Courses (<span className="font-mono tabular-nums">{draftCourses.length}</span>)
                </h2>
              </div>

              {draftCourses.length === 0 ? (
                <div className="py-12 px-4 rounded-xl bg-[#F7F9FC] border border-dashed border-[#DCE4EF] text-center space-y-2">
                  <Calendar className="w-8 h-8 text-[#64748B] mx-auto" />
                  <p className="text-xs text-[#64748B]">
                    Add your semester courses using the form to save your schedule and enter CampusX.
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5 max-h-[380px] overflow-y-auto pe-1">
                  {draftCourses.map((c) => {
                    const dec = decodeAsuClassroom(c.classroom);
                    return (
                      <div
                        key={c.courseId}
                        className={`p-3.5 rounded-xl border flex items-start justify-between gap-3 text-xs ${
                          editingDraftId === c.courseId
                            ? 'bg-[#EEF3F9] border-[#0284C7]'
                            : 'bg-[#F7F9FC] border-[#E2E8F0]'
                        }`}
                      >
                        <div className="space-y-1 min-w-0">
                          <div className="font-bold text-[#0F172A] leading-snug break-words">
                            {c.courseName}
                          </div>
                          <div className="text-[11px] text-[#475569] flex items-start gap-1.5">
                            <Clock className="w-3 h-3 text-[#0F172A] shrink-0 mt-0.5" />
                            <span className="leading-snug break-words">
                              {c.days.join('/')} · {formatTime12h(c.startTime)} - {formatTime12h(c.endTime)}
                            </span>
                          </div>
                          <div className="text-[11px] text-[#047857] flex items-start gap-1.5">
                            <MapPin className="w-3 h-3 shrink-0 mt-0.5" />
                            <span className="leading-snug break-words">
                              {c.classroom} — {dec.summaryEn}
                            </span>
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            disabled={isSaving}
                            onClick={() => handleEditDraft(c)}
                            aria-label="Edit draft course"
                            className="p-2 rounded-lg hover:bg-[#EEF3F9] text-[#64748B] hover:text-[#0F172A] transition-colors cursor-pointer disabled:opacity-40"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            disabled={isSaving}
                            onClick={() => handleRemoveDraft(c.courseId)}
                            aria-label="Remove draft course"
                            className="p-2 rounded-lg hover:bg-[#FFF1F2] text-[#64748B] hover:text-[#BE123C] transition-colors cursor-pointer disabled:opacity-40"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <button
              type="button"
              disabled={draftCourses.length === 0 || isSaving}
              onClick={handleFinish}
              className="w-full h-12 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              {isSaving ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Saving Schedule...</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Save Schedule & Enter CampusX</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
