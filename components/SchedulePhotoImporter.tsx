'use client';

import React, { useRef, useState } from 'react';
import { Course } from '@/types/campusx';
import { useStore } from '@/lib/store';
import {
  decodeAsuClassroom,
  findCourseTimeConflict,
  formatTime12h,
} from '@/lib/asu-campus';
import {
  Upload,
  Camera,
  Loader2,
  CheckCircle2,
  AlertTriangle,
  ShieldAlert,
  X,
  Clock,
  MapPin,
  Sparkles,
  Check,
  Pencil,
  Trash2,
  Plus,
} from 'lucide-react';

interface SchedulePhotoImporterProps {
  existingCourses: Course[];
  onImportCourses: (selectedCourses: Course[]) => Promise<void> | void;
  compact?: boolean;
}

const WEEK_DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu'] as const;

async function compressScheduleImage(file: File): Promise<{ dataUrl: string; mimeType: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read selected image file.'));
    reader.onload = () => {
      const img = new window.Image();
      img.onerror = () => {
        if (typeof reader.result === 'string') {
          resolve({ dataUrl: reader.result, mimeType: file.type || 'image/jpeg' });
        } else {
          reject(new Error('Unsupported image format.'));
        }
      };
      img.onload = () => {
        const MAX_DIM = 1600;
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
        const compressed = canvas.toDataURL('image/jpeg', 0.88);
        resolve({ dataUrl: compressed, mimeType: 'image/jpeg' });
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function SchedulePhotoImporter({
  existingCourses,
  onImportCourses,
  compact = false,
}: SchedulePhotoImporterProps) {
  const { pushNotification, showToast } = useStore();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [isOpen, setIsOpen] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isScanning, setIsScanning] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [inappropriateWarning, setInappropriateWarning] = useState<string | null>(null);
  const [extractedCourses, setExtractedCourses] = useState<Course[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [editingCourseId, setEditingCourseId] = useState<string | null>(null);

  const resetModal = () => {
    setPreviewUrl(null);
    setErrorMsg(null);
    setInappropriateWarning(null);
    setExtractedCourses([]);
    setSelectedIds(new Set());
    setEditingCourseId(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleClose = () => {
    if (isScanning || isImporting) return;
    setIsOpen(false);
    resetModal();
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setErrorMsg('Please select a valid image file (JPG, PNG, or WEBP).');
      return;
    }

    setErrorMsg(null);
    setInappropriateWarning(null);
    setExtractedCourses([]);
    setSelectedIds(new Set());
    setEditingCourseId(null);
    setIsScanning(true);

    try {
      const { dataUrl, mimeType } = await compressScheduleImage(file);
      setPreviewUrl(dataUrl);

      const res = await fetch('/api/ai/parse-schedule', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ imageBase64: dataUrl, mimeType }),
      });

      const data = await res.json().catch(() => ({}));

      if (data?.inappropriateContent) {
        const warnText = `${data.errorAr || ''} ${data.error || ''}`.trim();
        setPreviewUrl(null);
        setInappropriateWarning(warnText);
        pushNotification({
          title: 'تنبيه محتوى غير لائق / Inappropriate Image Warning',
          message:
            data.errorAr ||
            data.error ||
            'The uploaded image was rejected for inappropriate content.',
          category: 'system',
          targetView: 'courses',
          severity: 'error',
        });
        return;
      }

      if (!res.ok) {
        const msg = data?.error || 'Could not read the schedule photo. Please try a clearer image.';
        setErrorMsg(msg);
        showToast(msg, 'warning');
        return;
      }

      const found: Course[] = Array.isArray(data?.courses) ? data.courses : [];
      if (found.length === 0) {
        setErrorMsg(
          'No courses were detected in this image. Please upload a clearer photo of your university course schedule.'
        );
        return;
      }

      setExtractedCourses(found);
      // Pre-select courses that do not conflict with existing courses
      const preselected = new Set<string>();
      const running: Course[] = [...existingCourses];
      for (const c of found) {
        const conflict = findCourseTimeConflict(c, running);
        if (!conflict) {
          preselected.add(c.courseId);
          running.push(c);
        }
      }
      setSelectedIds(preselected.size > 0 ? preselected : new Set(found.map((c) => c.courseId)));
      showToast(`Detected ${found.length} courses — you can review or edit any course before adding.`, 'success');
    } catch {
      setErrorMsg('Failed to process the schedule image. Please try again.');
    } finally {
      setIsScanning(false);
    }
  };

  const toggleSelection = (courseId: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(courseId)) next.delete(courseId);
      else next.add(courseId);
      return next;
    });
  };

  const updateExtractedCourse = (courseId: string, patch: Partial<Course>) => {
    setExtractedCourses((prev) =>
      prev.map((c) => {
        if (c.courseId !== courseId) return c;
        const next: Course = { ...c, ...patch };
        if (typeof patch.classroom === 'string') {
          const decoded = decodeAsuClassroom(patch.classroom);
          next.building = decoded.isValid
            ? decoded.isOnlineTeams
              ? 'Microsoft Teams (Online)'
              : `Bldg ${decoded.buildingCode} — ${decoded.buildingNameEn}`
            : next.building;
        }
        return next;
      })
    );
  };

  const toggleCourseDay = (courseId: string, day: string) => {
    setExtractedCourses((prev) =>
      prev.map((c) => {
        if (c.courseId !== courseId) return c;
        const has = c.days.includes(day);
        const updatedDays = has
          ? c.days.filter((d) => d !== day)
          : [...c.days, day].sort(
              (a, b) =>
                WEEK_DAYS.indexOf(a as (typeof WEEK_DAYS)[number]) -
                WEEK_DAYS.indexOf(b as (typeof WEEK_DAYS)[number])
            );
        // Keep at least one day selected
        if (updatedDays.length === 0) return c;
        return { ...c, days: updatedDays };
      })
    );
  };

  const removeExtractedCourse = (courseId: string) => {
    setExtractedCourses((prev) => prev.filter((c) => c.courseId !== courseId));
    setSelectedIds((prev) => {
      const next = new Set(prev);
      next.delete(courseId);
      return next;
    });
    if (editingCourseId === courseId) setEditingCourseId(null);
  };

  const addBlankExtractedCourse = () => {
    const newId = `ocr_manual_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
    const blank: Course = {
      courseId: newId,
      courseCode: '',
      courseName: 'New Course',
      creditHours: 3,
      instructorName: '',
      instructorEmail: '',
      classroom: '1104',
      building: 'Bldg 1 — Faculty of Information Technology',
      days: ['Sun', 'Tue', 'Thu'],
      startTime: '10:00',
      endTime: '11:00',
      color: '#35C8FF',
    };
    setExtractedCourses((prev) => [...prev, blank]);
    setSelectedIds((prev) => new Set(prev).add(newId));
    setEditingCourseId(newId);
  };

  const handleConfirmImport = async () => {
    const chosen = extractedCourses
      .filter((c) => selectedIds.has(c.courseId))
      .map((c) => ({
        ...c,
        courseName: c.courseName.trim() || c.courseCode.trim() || 'Untitled Course',
        courseCode: c.courseCode.trim().toUpperCase(),
        classroom: c.classroom.trim() || '000',
        days: c.days.length > 0 ? c.days : ['Sun', 'Tue', 'Thu'],
      }));
    if (chosen.length === 0 || isImporting) return;

    setIsImporting(true);
    try {
      await onImportCourses(chosen);
      setIsOpen(false);
      resetModal();
    } finally {
      setIsImporting(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        className={
          compact
            ? 'h-10 px-4 rounded-xl bg-[#EEF3F9] hover:bg-[#E2EAF4] border border-[#CBD5E1] text-[#0F172A] font-semibold text-xs inline-flex items-center gap-2 transition-colors cursor-pointer shrink-0'
            : 'h-10 px-4 rounded-xl bg-white hover:bg-[#F8FAFC] border border-[#DCE4EF] text-[#0F172A] font-semibold text-xs inline-flex items-center gap-2 transition-colors cursor-pointer shrink-0'
        }
      >
        <Camera className="w-4 h-4 text-[#0284C7]" />
        <span>Import from Schedule Photo</span>
      </button>

      {isOpen && (
        <div
          onClick={handleClose}
          className="fixed inset-0 z-[60] bg-[#0F172A]/50 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl bg-white rounded-2xl border border-[#E5EAF1] shadow-2xl overflow-hidden my-auto max-h-[92vh] flex flex-col"
          >
            {/* Header */}
            <div className="px-5 py-4 border-b border-[#EEF2F6] flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-[#F0F9FF] text-[#0284C7] flex items-center justify-center shrink-0">
                  <Sparkles className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-[#0F172A] truncate">
                    Auto-Add Courses from Schedule Photo
                  </h3>
                  <p className="text-[11px] text-[#64748B]">
                    Upload your schedule photo, review or edit any detected course, then add them all automatically.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleClose}
                disabled={isScanning || isImporting}
                aria-label="Close schedule importer"
                className="p-1.5 rounded-lg hover:bg-[#F1F5F9] text-[#64748B] hover:text-[#0F172A] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Body */}
            <div className="p-5 overflow-y-auto space-y-4">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleFileChange}
                className="hidden"
              />

              {/* Inappropriate Content Warning */}
              {inappropriateWarning && (
                <div className="p-4 rounded-xl bg-[#FFF1F2] border-2 border-[#FECDD3] text-[#9F1239] space-y-1.5">
                  <div className="flex items-center gap-2 text-xs font-bold">
                    <ShieldAlert className="w-4 h-4 shrink-0 text-[#BE123C]" />
                    <span>Warning: Inappropriate Image Blocked · تنبيه محتوى غير لائق</span>
                  </div>
                  <p className="text-xs leading-relaxed">{inappropriateWarning}</p>
                </div>
              )}

              {/* Regular Error */}
              {errorMsg && (
                <div className="p-3.5 rounded-xl bg-[#FFFBEB] border border-[#FDE68A] text-[#92400E] text-xs flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {/* Upload Dropzone */}
              {!previewUrl ? (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isScanning}
                  className="w-full py-10 px-6 rounded-2xl border-2 border-dashed border-[#CBD5E1] hover:border-[#0284C7] hover:bg-[#F0F9FF]/40 transition-colors flex flex-col items-center justify-center gap-2.5 text-center cursor-pointer"
                >
                  <div className="w-12 h-12 rounded-2xl bg-[#F0F9FF] text-[#0284C7] flex items-center justify-center">
                    <Upload className="w-5 h-5" />
                  </div>
                  <div className="space-y-1">
                    <div className="text-sm font-semibold text-[#0F172A]">
                      Upload University Schedule Photo · رفع صورة الجدول الجامعي
                    </div>
                    <p className="text-xs text-[#64748B]">
                      Supports screenshots or clear camera photos of Arabic &amp; English ASU schedules (JPG, PNG, WEBP)
                    </p>
                  </div>
                </button>
              ) : (
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 p-3 rounded-xl bg-[#F8FAFC] border border-[#E5EAF1]">
                  <div className="flex items-center gap-3 min-w-0">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={previewUrl}
                      alt="Uploaded schedule preview"
                      className="w-16 h-12 rounded-lg object-cover border border-[#DCE4EF] shrink-0"
                    />
                    <div className="text-xs min-w-0">
                      <div className="font-semibold text-[#0F172A]">Schedule Image Loaded</div>
                      <div className="text-[#64748B]">
                        {isScanning
                          ? 'Reading courses, rooms & timings...'
                          : `${extractedCourses.length} courses extracted · click Edit to adjust any detail`}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={isScanning}
                    onClick={() => fileInputRef.current?.click()}
                    className="h-8 px-3 rounded-lg bg-white border border-[#DCE4EF] hover:bg-[#F1F5F9] text-xs font-medium text-[#334155] cursor-pointer shrink-0"
                  >
                    Upload Another Photo
                  </button>
                </div>
              )}

              {/* Scanning Progress */}
              {isScanning && (
                <div className="py-8 flex flex-col items-center justify-center gap-2.5 text-center">
                  <Loader2 className="w-7 h-7 animate-spin text-[#0284C7]" />
                  <div className="text-xs font-semibold text-[#0F172A]">
                    Scanning your schedule image...
                  </div>
                  <div className="text-[11px] text-[#64748B]">
                    Extracting course titles, lecture days, timings, and ASU classrooms.
                  </div>
                </div>
              )}

              {/* Extracted Courses Preview & Inline Editor List */}
              {!isScanning && extractedCourses.length > 0 && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-[#0F172A]">
                      Detected Courses ({selectedIds.size} of {extractedCourses.length} selected)
                    </span>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={addBlankExtractedCourse}
                        className="inline-flex items-center gap-1 text-[#047857] hover:underline font-medium cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add Course</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (selectedIds.size === extractedCourses.length) {
                            setSelectedIds(new Set());
                          } else {
                            setSelectedIds(new Set(extractedCourses.map((c) => c.courseId)));
                          }
                        }}
                        className="text-[#0284C7] hover:underline font-medium cursor-pointer"
                      >
                        {selectedIds.size === extractedCourses.length ? 'Unselect All' : 'Select All'}
                      </button>
                    </div>
                  </div>

                  <div className="space-y-2.5 max-h-[380px] overflow-y-auto pe-1">
                    {extractedCourses.map((c) => {
                      const isSelected = selectedIds.has(c.courseId);
                      const isEditing = editingCourseId === c.courseId;
                      const decoded = decodeAsuClassroom(c.classroom);
                      const otherSelected = extractedCourses.filter(
                        (other) => other.courseId !== c.courseId && selectedIds.has(other.courseId)
                      );
                      const conflict = findCourseTimeConflict(c, [
                        ...existingCourses,
                        ...otherSelected,
                      ]);

                      return (
                        <div
                          key={c.courseId}
                          className={`p-3.5 rounded-xl border transition-colors ${
                            isEditing
                              ? 'bg-[#F8FAFC] border-[#0284C7] ring-1 ring-[#0284C7]/20'
                              : isSelected
                              ? 'bg-[#F0F9FF]/60 border-[#0284C7]'
                              : 'bg-white border-[#E5EAF1] hover:bg-[#F8FAFC]'
                          }`}
                        >
                          <div className="flex items-start gap-3">
                            <button
                              type="button"
                              onClick={() => toggleSelection(c.courseId)}
                              aria-label={`Select ${c.courseName}`}
                              className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 mt-0.5 cursor-pointer ${
                                isSelected
                                  ? 'bg-[#0284C7] border-[#0284C7] text-white'
                                  : 'bg-white border-[#CBD5E1]'
                              }`}
                            >
                              {isSelected && <Check className="w-3.5 h-3.5" />}
                            </button>

                            <div className="flex-1 min-w-0 space-y-1 text-xs">
                              <div className="flex items-start justify-between gap-2">
                                <div
                                  onClick={() => !isEditing && toggleSelection(c.courseId)}
                                  className="flex flex-wrap items-center gap-2 min-w-0 cursor-pointer"
                                >
                                  {c.courseCode && (
                                    <span className="font-mono text-[11px] font-semibold px-1.5 py-0.5 rounded bg-[#EEF3F9] text-[#0F1F38]">
                                      {c.courseCode}
                                    </span>
                                  )}
                                  <span className="font-bold text-[#0F172A] break-words">
                                    {c.courseName || 'Untitled Course'}
                                  </span>
                                </div>

                                <div className="flex items-center gap-1 shrink-0">
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setEditingCourseId(isEditing ? null : c.courseId);
                                    }}
                                    className={`px-2 py-1 rounded-lg text-[11px] font-medium inline-flex items-center gap-1 transition-colors cursor-pointer ${
                                      isEditing
                                        ? 'bg-[#0F1F38] text-white'
                                        : 'bg-white border border-[#DCE4EF] text-[#334155] hover:bg-[#EEF3F9]'
                                    }`}
                                  >
                                    {isEditing ? (
                                      <>
                                        <Check className="w-3 h-3" />
                                        <span>Done</span>
                                      </>
                                    ) : (
                                      <>
                                        <Pencil className="w-3 h-3" />
                                        <span>Edit</span>
                                      </>
                                    )}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      removeExtractedCourse(c.courseId);
                                    }}
                                    aria-label={`Remove ${c.courseName}`}
                                    className="p-1.5 rounded-lg text-[#64748B] hover:text-[#BE123C] hover:bg-[#FFF1F2] transition-colors cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>

                              {!isEditing && (
                                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[#475569]">
                                  <span className="inline-flex items-center gap-1">
                                    <Clock className="w-3 h-3 text-[#0284C7]" />
                                    {c.days.join('/')} · {formatTime12h(c.startTime)} –{' '}
                                    {formatTime12h(c.endTime)}
                                  </span>
                                  <span className="inline-flex items-center gap-1 text-[#047857]">
                                    <MapPin className="w-3 h-3" />
                                    {c.classroom}
                                    {decoded.isValid ? ` (${decoded.buildingNameEn})` : ''}
                                  </span>
                                  {c.instructorName && (
                                    <span className="text-[#64748B]">{c.instructorName}</span>
                                  )}
                                </div>
                              )}

                              {/* Inline Editor Form */}
                              {isEditing && (
                                <div className="mt-2.5 pt-2.5 border-t border-[#E2E8F0] space-y-2.5">
                                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                                    <div className="sm:col-span-2">
                                      <label className="block text-[10px] font-semibold text-[#475569] mb-1">
                                        Course Name
                                      </label>
                                      <input
                                        type="text"
                                        value={c.courseName}
                                        onChange={(e) =>
                                          updateExtractedCourse(c.courseId, {
                                            courseName: e.target.value,
                                          })
                                        }
                                        placeholder="e.g. Data Structures"
                                        className="w-full h-8 px-2.5 rounded-lg bg-white border border-[#CBD5E1] focus:border-[#0284C7] focus:outline-none text-xs text-[#0F172A]"
                                      />
                                    </div>
                                    <div>
                                      <label className="block text-[10px] font-semibold text-[#475569] mb-1">
                                        Course Code
                                      </label>
                                      <input
                                        type="text"
                                        value={c.courseCode}
                                        onChange={(e) =>
                                          updateExtractedCourse(c.courseId, {
                                            courseCode: e.target.value,
                                          })
                                        }
                                        placeholder="CS201"
                                        className="w-full h-8 px-2.5 rounded-lg bg-white border border-[#CBD5E1] focus:border-[#0284C7] focus:outline-none text-xs font-mono text-[#0F172A]"
                                      />
                                    </div>
                                  </div>

                                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                                    <div>
                                      <label className="block text-[10px] font-semibold text-[#475569] mb-1">
                                        Classroom / Hall
                                      </label>
                                      <input
                                        type="text"
                                        value={c.classroom}
                                        onChange={(e) =>
                                          updateExtractedCourse(c.courseId, {
                                            classroom: e.target.value,
                                          })
                                        }
                                        placeholder="1104 or 000"
                                        className="w-full h-8 px-2.5 rounded-lg bg-white border border-[#CBD5E1] focus:border-[#0284C7] focus:outline-none text-xs font-mono text-[#0F172A]"
                                      />
                                      <div className="text-[10px] mt-0.5 text-[#047857] truncate">
                                        {decoded.isValid
                                          ? decoded.summaryEn
                                          : 'Enter ASU room code or 000 for online'}
                                      </div>
                                    </div>

                                    <div>
                                      <label className="block text-[10px] font-semibold text-[#475569] mb-1">
                                        Start Time
                                      </label>
                                      <input
                                        type="time"
                                        value={c.startTime}
                                        onChange={(e) =>
                                          updateExtractedCourse(c.courseId, {
                                            startTime: e.target.value,
                                          })
                                        }
                                        className="w-full h-8 px-2 rounded-lg bg-white border border-[#CBD5E1] focus:border-[#0284C7] focus:outline-none text-xs font-mono text-[#0F172A]"
                                      />
                                    </div>

                                    <div>
                                      <label className="block text-[10px] font-semibold text-[#475569] mb-1">
                                        End Time
                                      </label>
                                      <input
                                        type="time"
                                        value={c.endTime}
                                        onChange={(e) =>
                                          updateExtractedCourse(c.courseId, {
                                            endTime: e.target.value,
                                          })
                                        }
                                        className="w-full h-8 px-2 rounded-lg bg-white border border-[#CBD5E1] focus:border-[#0284C7] focus:outline-none text-xs font-mono text-[#0F172A]"
                                      />
                                    </div>
                                  </div>

                                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-end">
                                    <div className="sm:col-span-2">
                                      <label className="block text-[10px] font-semibold text-[#475569] mb-1">
                                        Lecture Days
                                      </label>
                                      <div className="flex flex-wrap gap-1.5">
                                        {WEEK_DAYS.map((day) => {
                                          const active = c.days.includes(day);
                                          return (
                                            <button
                                              key={day}
                                              type="button"
                                              onClick={() => toggleCourseDay(c.courseId, day)}
                                              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                                                active
                                                  ? 'bg-[#0F1F38] border-[#0F1F38] text-white'
                                                  : 'bg-white border-[#CBD5E1] text-[#475569] hover:bg-[#F1F5F9]'
                                              }`}
                                            >
                                              {day}
                                            </button>
                                          );
                                        })}
                                      </div>
                                    </div>

                                    <div>
                                      <label className="block text-[10px] font-semibold text-[#475569] mb-1">
                                        Credits
                                      </label>
                                      <select
                                        value={c.creditHours || 3}
                                        onChange={(e) =>
                                          updateExtractedCourse(c.courseId, {
                                            creditHours: Number(e.target.value),
                                          })
                                        }
                                        className="w-full h-8 px-2 rounded-lg bg-white border border-[#CBD5E1] focus:border-[#0284C7] focus:outline-none text-xs text-[#0F172A]"
                                      >
                                        {[1, 2, 3, 4, 5, 6].map((h) => (
                                          <option key={h} value={h}>
                                            {h} hrs
                                          </option>
                                        ))}
                                      </select>
                                    </div>
                                  </div>

                                  <div>
                                    <label className="block text-[10px] font-semibold text-[#475569] mb-1">
                                      Instructor (Optional)
                                    </label>
                                    <input
                                      type="text"
                                      value={c.instructorName || ''}
                                      onChange={(e) =>
                                        updateExtractedCourse(c.courseId, {
                                          instructorName: e.target.value,
                                        })
                                      }
                                      placeholder="Dr. ..."
                                      className="w-full h-8 px-2.5 rounded-lg bg-white border border-[#CBD5E1] focus:border-[#0284C7] focus:outline-none text-xs text-[#0F172A]"
                                    />
                                  </div>
                                </div>
                              )}

                              {conflict && (
                                <div className="text-[11px] text-[#B45309] font-medium flex items-center gap-1 pt-0.5">
                                  <AlertTriangle className="w-3 h-3 shrink-0" />
                                  <span>
                                    Time overlap with {conflict.conflictingCourse} (
                                    {conflict.overlappingDays.join(', ')})
                                  </span>
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="px-5 py-3.5 border-t border-[#EEF2F6] bg-[#F8FAFC] flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={handleClose}
                disabled={isScanning || isImporting}
                className="h-10 px-4 rounded-xl bg-white border border-[#DCE4EF] hover:bg-[#F1F5F9] text-xs font-medium text-[#334155] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmImport}
                disabled={isScanning || isImporting || selectedIds.size === 0}
                className="h-10 px-5 rounded-xl bg-[#0F1F38] hover:bg-[#192F52] disabled:opacity-45 disabled:cursor-not-allowed text-white text-xs font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer"
              >
                {isImporting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Adding Courses...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    <span>
                      Add {selectedIds.size > 0 ? `${selectedIds.size} ` : ''}Courses Automatically
                    </span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
