'use client';

import React, { useMemo, useState } from 'react';
import { useStore } from '@/lib/store';
import { Course } from '@/types/campusx';
import {
  ASU_BUILDINGS,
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
  BookOpen,
  Plus,
  Trash2,
  MapPin,
  Clock,
  X,
  Loader2,
  AlertTriangle,
  Lock,
  Pencil,
} from 'lucide-react';
import { SchedulePhotoImporter } from '@/components/SchedulePhotoImporter';

const DAYS_OPTIONS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu'];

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

export function CourseManagerView() {
  const { courses, addCourse, addCoursesBatch, updateCourse, deleteCourse, showToast, t } =
    useStore();

  const [showModal, setShowModal] = useState(false);
  const [editingCourseId, setEditingCourseId] = useState<string | null>(null);
  const [submittingCourseId, setSubmittingCourseId] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [deletingCourseId, setDeletingCourseId] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [classroom, setClassroom] = useState('1104');
  const [days, setDays] = useState<string[]>(['Sun', 'Tue', 'Thu']);
  const [startTime, setStartTime] = useState('10:00');
  const [endTime, setEndTime] = useState('11:00');

  const decodedPreview = decodeAsuClassroom(classroom);

  const comparisonCourses = useMemo(() => {
    const excludeId = editingCourseId || submittingCourseId;
    return excludeId ? courses.filter((c) => c.courseId !== excludeId) : courses;
  }, [courses, editingCourseId, submittingCourseId]);

  const blockedIntervals = useMemo(
    () => getBlockedIntervalsForDays(days, comparisonCourses),
    [days, comparisonCourses]
  );

  const startTimeSlots = useMemo(() => {
    const base = getStartTimeSlots(days, comparisonCourses);
    const normStart = normalizeTimeHHMM(startTime);
    const startMins = parseTimeToMinutes(normStart);
    if (
      startMins >= 0 &&
      normStart &&
      !base.some((s) => s.value === normStart) &&
      !blockedIntervals.some((b) => startMins >= b.start && startMins < b.end)
    ) {
      return [
        ...base,
        {
          value: normStart,
          label: formatTime12h(normStart),
          minutes: startMins,
          disabled: false,
        },
      ].sort((a, b) => a.minutes - b.minutes);
    }
    return base;
  }, [days, comparisonCourses, startTime, blockedIntervals]);

  const endTimeSlots = useMemo(() => {
    const base = getEndTimeSlots(startTime, days, comparisonCourses);
    const normStart = normalizeTimeHHMM(startTime);
    const normEnd = normalizeTimeHHMM(endTime);
    const startMins = parseTimeToMinutes(normStart);
    const endMins = parseTimeToMinutes(normEnd);
    if (
      startMins >= 0 &&
      endMins > startMins &&
      normEnd &&
      !base.some((s) => s.value === normEnd) &&
      !findCourseTimeConflict({ days, startTime: normStart, endTime: normEnd }, comparisonCourses)
    ) {
      return [
        ...base,
        {
          value: normEnd,
          label: formatTime12h(normEnd),
          minutes: endMins,
          disabled: false,
        },
      ].sort((a, b) => a.minutes - b.minutes);
    }
    return base;
  }, [startTime, days, comparisonCourses, endTime]);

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
      return 'No free time slots remain on the selected days.';
    }
    const startMins = parseTimeToMinutes(startTime);
    const endMins = parseTimeToMinutes(endTime);
    const conflict = findCourseTimeConflict({ days, startTime, endTime }, comparisonCourses);
    if (conflict) {
      return `Schedule conflict with "${conflict.conflictingCourse}" on ${conflict.overlappingDays.join(', ')} (${conflict.timeRange}).`;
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

  const openAddModal = () => {
    setFormError(null);
    setEditingCourseId(null);
    setName('');
    setClassroom('1104');
    const defaultDays = ['Sun', 'Tue', 'Thu'];
    setDays(defaultDays);
    snapTimesForDays(defaultDays, courses, '10:00', '11:00');
    setShowModal(true);
  };

  const openEditModal = (course: Course) => {
    setFormError(null);
    setEditingCourseId(course.courseId);
    setName(course.courseName);
    setClassroom(course.classroom);
    setDays(course.days.length > 0 ? [...course.days] : ['Sun', 'Tue', 'Thu']);
    setStartTime(normalizeTimeHHMM(course.startTime) || '10:00');
    setEndTime(normalizeTimeHHMM(course.endTime) || '11:00');
    setShowModal(true);
  };

  const closeModal = () => {
    if (isSubmitting) return;
    setShowModal(false);
    setEditingCourseId(null);
    setFormError(null);
  };

  const toggleDay = (dayId: string) => {
    setFormError(null);
    const nextDays = days.includes(dayId)
      ? days.filter((d) => d !== dayId)
      : [...days, dayId];
    setDays(nextDays);
    snapTimesForDays(nextDays, comparisonCourses, startTime, endTime);
  };

  const handleStartTimeChange = (nextStart: string) => {
    setFormError(null);
    setStartTime(nextStart);
    const nextEnd = pickBestEndTime(nextStart, endTime, days, comparisonCourses);
    setEndTime(nextEnd);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting || !name.trim() || !classroom.trim()) return;

    if (liveTimeError) {
      setFormError(liveTimeError);
      return;
    }

    const dec = decodeAsuClassroom(classroom);
    const normStart = normalizeTimeHHMM(startTime);
    const normEnd = normalizeTimeHHMM(endTime);

    setFormError(null);
    setIsSubmitting(true);
    try {
      if (editingCourseId) {
        setSubmittingCourseId(editingCourseId);
        const existing = courses.find((c) => c.courseId === editingCourseId);
        const updatedCourse: Course = {
          courseId: editingCourseId,
          courseCode: existing?.courseCode || '',
          courseName: name.trim(),
          creditHours: existing?.creditHours || 3,
          instructorName: existing?.instructorName || '',
          instructorEmail: existing?.instructorEmail || '',
          building: dec.isValid ? dec.buildingNameEn : ASU_BUILDINGS[0].nameEn,
          classroom: classroom.trim(),
          days,
          startTime: normStart,
          endTime: normEnd,
          color: existing?.color || '#0F1F38',
          syllabus: existing?.syllabus || '',
        };
        const res = await updateCourse(editingCourseId, updatedCourse);
        if (!res.ok) {
          setFormError(res.error || 'Could not update course due to schedule conflict.');
          return;
        }
      } else {
        const newCourseId = `crs_${Date.now()}`;
        setSubmittingCourseId(newCourseId);
        const newCourse: Course = {
          courseId: newCourseId,
          courseCode: '',
          courseName: name.trim(),
          creditHours: 3,
          instructorName: '',
          instructorEmail: '',
          building: dec.isValid ? dec.buildingNameEn : ASU_BUILDINGS[0].nameEn,
          classroom: classroom.trim(),
          days,
          startTime: normStart,
          endTime: normEnd,
          color: '#0F1F38',
          syllabus: '',
        };
        const res = await addCourse(newCourse);
        if (!res.ok) {
          setFormError(res.error || 'Could not add course due to schedule conflict.');
          return;
        }
      }
      setShowModal(false);
      setEditingCourseId(null);
      setName('');
      setClassroom('1104');
      setFormError(null);
    } finally {
      setSubmittingCourseId(null);
      setIsSubmitting(false);
    }
  };

  const handleDelete = async (courseId: string) => {
    if (deletingCourseId === courseId) return;
    setDeletingCourseId(courseId);
    try {
      await deleteCourse(courseId);
    } finally {
      setDeletingCourseId(null);
    }
  };

  const activeError = isSubmitting ? null : (formError || liveTimeError);

  return (
    <div className="space-y-6">
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-[#0F172A] tracking-tight">{t.nav.courses}</h2>
          <p className="text-sm text-[#64748B] mt-0.5">
            {courses.length} {courses.length === 1 ? 'course' : 'courses'} enrolled
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-auto">
          <SchedulePhotoImporter
            existingCourses={courses}
            onImportCourses={async (selected) => {
              const res = await addCoursesBatch(selected);
              if (res.addedCount === 0 && res.conflicts.length > 0) {
                showToast(`No courses added: ${res.conflicts[0]}`, 'warning');
              }
            }}
          />
          <button
            type="button"
            onClick={openAddModal}
            className="h-10 px-4 rounded-xl bg-[#0F1F38] hover:bg-[#192F52] text-white font-semibold text-xs inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add Course</span>
          </button>
        </div>
      </header>

      <section className="space-y-4">
        {courses.length === 0 ? (
          <div className="bg-white rounded-2xl border border-[#E5EAF1] py-12 px-6 text-center space-y-3">
            <BookOpen className="w-7 h-7 text-[#94A3B8] mx-auto" />
            <div className="text-sm font-medium text-[#0F172A]">No courses added yet</div>
            <p className="text-xs text-[#64748B] max-w-sm mx-auto">
              Add your classes manually or upload a photo of your ASU schedule to import them automatically.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
              <SchedulePhotoImporter
                existingCourses={courses}
                onImportCourses={async (selected) => {
                  await addCoursesBatch(selected);
                }}
              />
              <button
                type="button"
                onClick={openAddModal}
                className="px-4 h-10 rounded-xl bg-[#0F1F38] hover:bg-[#192F52] text-white font-semibold text-xs inline-flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add First Course</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {courses.map((course: Course) => {
              const dec = decodeAsuClassroom(course.classroom);
              const isDeleting = deletingCourseId === course.courseId;
              return (
                <article
                  key={course.courseId}
                  className="bg-white rounded-2xl border border-[#E5EAF1] p-4 sm:p-5 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-3 min-w-0">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-base font-bold text-[#0F172A] capitalize leading-snug break-words">
                          {course.courseName}
                        </h3>
                        {course.courseCode && (
                          <span className="font-mono text-[11px] font-semibold text-[#475569] bg-[#F4F6F9] border border-[#E5EAF1] px-2 py-0.5 rounded-md shrink-0">
                            {course.courseCode}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="space-y-2 text-xs">
                      <div className="flex items-start gap-2 text-[#334155]">
                        <Clock className="w-3.5 h-3.5 text-[#0284C7] shrink-0 mt-0.5" />
                        <span className="font-mono tabular-nums leading-snug break-words">
                          {course.days.join(', ')} · {formatTime12h(course.startTime)} –{' '}
                          {formatTime12h(course.endTime)}
                        </span>
                      </div>
                      <div className="flex items-start gap-2 text-[#475569]">
                        <MapPin className="w-3.5 h-3.5 text-[#64748B] shrink-0 mt-0.5" />
                        <span className="leading-snug break-words">
                          Room {course.classroom}
                          {dec.isValid ? ` · ${dec.buildingNameEn}` : ''}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-[#EEF2F6] flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => openEditModal(course)}
                      disabled={isDeleting}
                      className="h-9 px-3.5 rounded-xl bg-[#F4F6F9] hover:bg-[#E9EEF5] text-[#0F172A] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors disabled:opacity-50"
                    >
                      <Pencil className="w-3.5 h-3.5 text-[#475569]" />
                      <span>Edit</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleDelete(course.courseId)}
                      disabled={isDeleting}
                      className="h-9 px-3 rounded-xl bg-[#FFF1F2] hover:bg-[#FFE4E6] text-[#BE123C] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors disabled:opacity-50"
                      aria-label="Remove course"
                    >
                      {isDeleting ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Trash2 className="w-3.5 h-3.5" />
                      )}
                      <span>Remove</span>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* ADD / EDIT COURSE MODAL */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[#0F172A]/40 backdrop-blur-xs">
          <div className="w-full max-w-md max-h-[90vh] overflow-y-auto rounded-2xl bg-white border border-[#E5EAF1] p-5 sm:p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between pb-3 border-b border-[#EEF2F6]">
              <h3 className="text-base font-semibold text-[#0F172A]">
                {editingCourseId ? 'Edit Course' : 'Add Course'}
              </h3>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={closeModal}
                className="p-2 rounded-lg hover:bg-[#F4F6F9] text-[#64748B] cursor-pointer disabled:opacity-40"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4 text-xs">
              <div>
                <label className="font-medium text-[#334155] block mb-1">Course Name *</label>
                <input
                  type="text"
                  placeholder="e.g. Distributed Systems"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  className="w-full h-10 px-3.5 rounded-xl bg-[#F8FAFC] border border-[#DCE4EF] text-sm text-[#0F172A] focus:bg-white focus:outline-none focus:border-[#0284C7]"
                />
              </div>

              <div>
                <label className="font-medium text-[#334155] block mb-1">Classroom *</label>
                <input
                  type="text"
                  placeholder="7106 / 1B12 / 14203"
                  value={classroom}
                  onChange={(e) => setClassroom(e.target.value)}
                  required
                  className="w-full h-10 px-3.5 rounded-xl bg-[#F8FAFC] border border-[#DCE4EF] text-sm text-[#0F172A] font-mono focus:bg-white focus:outline-none focus:border-[#0284C7]"
                />
              </div>

              {classroom.trim().length >= 3 && (
                <div className="p-3 rounded-xl bg-[#F4F6F9] text-xs text-[#334155]">
                  {decodedPreview.summaryEn}
                </div>
              )}

              <div>
                <label className="font-medium text-[#334155] block mb-1.5">Days</label>
                <div className="flex flex-wrap gap-1.5">
                  {DAYS_OPTIONS.map((d) => (
                    <button
                      type="button"
                      key={d}
                      disabled={isSubmitting}
                      onClick={() => toggleDay(d)}
                      className={`px-3.5 py-2 rounded-xl font-medium cursor-pointer disabled:opacity-60 transition-colors ${
                        days.includes(d)
                          ? 'bg-[#0F1F38] text-white'
                          : 'bg-[#F4F6F9] text-[#475569] hover:bg-[#E9EEF5]'
                      }`}
                    >
                      {d}
                    </button>
                  ))}
                </div>
              </div>

              {blockedIntervals.length > 0 && (
                <div className="p-3 rounded-xl bg-[#FFFBEB] border border-[#FDE68A] space-y-1.5">
                  <div className="text-[11px] font-semibold text-[#B45309] flex items-center gap-1.5">
                    <Lock className="w-3 h-3 shrink-0" />
                    <span>Booked times on selected days:</span>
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
                  <label className="font-medium text-[#334155] block mb-1">Start Time</label>
                  <select
                    value={startTime}
                    onChange={(e) => handleStartTimeChange(e.target.value)}
                    required
                    disabled={!hasAvailableStartSlot || isSubmitting}
                    className="w-full h-10 px-3 rounded-xl bg-[#F8FAFC] border border-[#DCE4EF] text-[#0F172A] font-mono focus:bg-white focus:outline-none focus:border-[#0284C7] disabled:opacity-50"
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
                  <label className="font-medium text-[#334155] block mb-1">End Time</label>
                  <select
                    value={endTime}
                    onChange={(e) => {
                      setFormError(null);
                      setEndTime(e.target.value);
                    }}
                    required
                    disabled={!hasAvailableEndSlot || isSubmitting}
                    className="w-full h-10 px-3 rounded-xl bg-[#F8FAFC] border border-[#DCE4EF] text-[#0F172A] font-mono focus:bg-white focus:outline-none focus:border-[#0284C7] disabled:opacity-50"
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

              {activeError && (
                <div className="p-3 rounded-xl bg-[#FFF1F2] border border-[#FECDD3] text-[#BE123C] text-xs font-medium flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{activeError}</span>
                </div>
              )}

              <div className="pt-2 border-t border-[#EEF2F6] flex justify-end gap-2">
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={closeModal}
                  className="h-10 px-4 rounded-xl bg-[#F4F6F9] hover:bg-[#E9EEF5] text-[#475569] font-medium cursor-pointer disabled:opacity-40"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting || Boolean(liveTimeError)}
                  className="h-10 px-5 rounded-xl bg-[#0F1F38] hover:bg-[#192F52] text-white font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Saving...</span>
                    </>
                  ) : (
                    <span>{editingCourseId ? 'Save Changes' : 'Add Course'}</span>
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
