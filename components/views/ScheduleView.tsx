'use client';

import React, { useState, useEffect } from 'react';
import { useStore } from '@/lib/store';
import { ScheduleItem, ScheduleItemType } from '@/types/campusx';
import { decodeAsuClassroom, formatTime12h, parseTimeToMinutes } from '@/lib/asu-campus';
import {
  Calendar,
  Clock,
  MapPin,
  Plus,
  Trash2,
  X,
  Loader2,
} from 'lucide-react';

export function ScheduleView() {
  const { schedule, addScheduleItem, deleteScheduleItem, t } = useStore();

  const [activeFilter, setActiveFilter] = useState<'all' | ScheduleItemType>('all');
  const [viewMode, setViewMode] = useState<'day' | 'week'>('day');
  const [showAddModal, setShowAddModal] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const [title, setTitle] = useState('');
  const [type, setType] = useState<ScheduleItemType>('quiz');
  const [date, setDate] = useState('');
  const [startTime, setStartTime] = useState('11:00');
  const [endTime, setEndTime] = useState('12:00');
  const [location, setLocation] = useState('1104');
  const [description, setDescription] = useState('');

  useEffect(() => {
    const timer = setTimeout(() => {
      setDate(
        (prev) => prev || new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().split('T')[0]
      );
    }, 0);
    return () => clearTimeout(timer);
  }, []);

  const decodedLoc = decodeAsuClassroom(location);

  const filteredSchedule = schedule.filter((item: ScheduleItem) => {
    if (activeFilter === 'all') return true;
    return item.type === activeFilter;
  });

  const handleAddItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting || !title.trim()) return;
    if (parseTimeToMinutes(endTime) <= parseTimeToMinutes(startTime)) {
      return;
    }

    const effectiveDate = date || new Date().toISOString().split('T')[0];
    const dueIso =
      type !== 'class' && effectiveDate
        ? new Date(`${effectiveDate}T${startTime}:00`).toISOString()
        : undefined;
    const dec = decodeAsuClassroom(location);

    const newItem: ScheduleItem = {
      scheduleId: `sch_${Date.now()}`,
      courseId: 'custom',
      title: title.trim(),
      type,
      date: type !== 'class' ? effectiveDate : undefined,
      dueDateTime: dueIso,
      startTime,
      endTime,
      location: location.trim() || 'ASU',
      building: dec.isValid ? dec.buildingNameEn : 'ASU Campus',
      dayOfWeek: type === 'class' ? 'Sun/Tue/Thu' : undefined,
      description,
      status: 'upcoming',
    };

    setIsSubmitting(true);
    try {
      await addScheduleItem(newItem);
      setShowAddModal(false);
      setTitle('');
      setDescription('');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (deletingId === id) return;
    setDeletingId(id);
    try {
      await deleteScheduleItem(id);
    } finally {
      setDeletingId(null);
    }
  };

  const daysOfWeek = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu'];

  return (
    <div className="space-y-6">
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <h2 className="text-2xl font-bold text-[#0F172A] tracking-tight">{t.nav.schedule}</h2>

        <div className="flex items-center gap-2.5 self-start sm:self-auto">
          <div className="flex items-center gap-1 p-1 rounded-xl bg-[#E9EEF5] text-xs font-medium">
            <button
              type="button"
              onClick={() => setViewMode('day')}
              className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
                viewMode === 'day'
                  ? 'bg-white text-[#0F172A] font-semibold shadow-xs'
                  : 'text-[#64748B] hover:text-[#0F172A]'
              }`}
            >
              List
            </button>
            <button
              type="button"
              onClick={() => setViewMode('week')}
              className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
                viewMode === 'week'
                  ? 'bg-white text-[#0F172A] font-semibold shadow-xs'
                  : 'text-[#64748B] hover:text-[#0F172A]'
              }`}
            >
              Week
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowAddModal(true)}
            className="h-9 px-4 rounded-xl bg-[#0F1F38] hover:bg-[#192F52] text-white font-semibold text-xs inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Task</span>
          </button>
        </div>
      </header>

      <section className="bg-white rounded-2xl border border-[#E5EAF1] p-6 space-y-5">
        {viewMode === 'day' && (
          <div className="flex flex-wrap items-center gap-2">
            {[
              { id: 'all', label: 'All' },
              { id: 'class', label: 'Lectures' },
              { id: 'quiz', label: 'Quizzes' },
              { id: 'assignment', label: 'Assignments' },
              { id: 'exam', label: 'Exams' },
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setActiveFilter(f.id as 'all' | ScheduleItemType)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
                  activeFilter === f.id
                    ? 'bg-[#0F1F38] text-white'
                    : 'bg-[#F4F6F9] text-[#475569] hover:bg-[#E9EEF5]'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        )}

        {viewMode === 'day' ? (
          filteredSchedule.length === 0 ? (
            <div className="py-12 text-center space-y-2">
              <Calendar className="w-7 h-7 text-[#94A3B8] mx-auto" />
              <p className="text-sm text-[#64748B]">No items match this filter.</p>
            </div>
          ) : (
            <div className="divide-y divide-[#EEF2F6]">
              {filteredSchedule.map((item: ScheduleItem) => {
                const dec = decodeAsuClassroom(item.location);
                const isDeleting = deletingId === item.scheduleId;
                return (
                  <div
                    key={item.scheduleId}
                    className="py-4 first:pt-1 last:pb-1 flex items-center justify-between gap-4"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-[#0F172A]">{item.title}</span>
                        <span className="text-xs text-[#0284C7] font-medium capitalize">
                          {item.type}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#64748B]">
                        <span className="inline-flex items-center gap-1 font-mono tabular-nums text-[#334155]">
                          <Clock className="w-3.5 h-3.5 text-[#94A3B8]" />
                          {item.date || item.dayOfWeek} · {formatTime12h(item.startTime)} –{' '}
                          {formatTime12h(item.endTime)}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5 text-[#94A3B8]" />
                          {item.location}
                          {dec.isValid ? ` · ${dec.buildingNameEn}` : ''}
                        </span>
                      </div>
                      {item.description && (
                        <p className="text-xs text-[#64748B]">{item.description}</p>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => handleDelete(item.scheduleId)}
                      disabled={isDeleting}
                      className="p-2 rounded-lg hover:bg-[#FFF1F2] text-[#94A3B8] hover:text-[#BE123C] cursor-pointer shrink-0 disabled:opacity-50 transition-colors"
                      aria-label="Delete schedule item"
                    >
                      {isDeleting ? (
                        <Loader2 className="w-4 h-4 animate-spin text-[#BE123C]" />
                      ) : (
                        <Trash2 className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          )
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-5 divide-y md:divide-y-0 md:divide-x divide-[#EEF2F6]">
            {daysOfWeek.map((day) => {
              const dayItems = schedule.filter((s) => s.dayOfWeek?.includes(day));
              return (
                <div key={day} className="py-4 md:px-4 first:md:pl-0 last:md:pr-0 space-y-3 min-h-[200px]">
                  <div className="flex items-center justify-between pb-2 border-b border-[#EEF2F6]">
                    <span className="font-semibold text-sm text-[#0F172A]">{day}</span>
                    <span className="text-xs text-[#64748B] font-mono tabular-nums">
                      {dayItems.length}
                    </span>
                  </div>
                  {dayItems.length === 0 ? (
                    <p className="text-xs text-[#94A3B8]">No classes</p>
                  ) : (
                    <div className="space-y-3">
                      {dayItems.map((item) => (
                        <div key={item.scheduleId} className="text-xs space-y-0.5">
                          <div className="font-medium text-[#0F172A] leading-snug break-words">
                            {item.title}
                          </div>
                          <div className="text-[11px] text-[#64748B] font-mono tabular-nums">
                            {formatTime12h(item.startTime)} · {item.location}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* ADD TASK MODAL */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[#0F172A]/40 backdrop-blur-xs">
          <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl bg-white border border-[#E5EAF1] p-5 sm:p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between pb-3 border-b border-[#EEF2F6]">
              <h3 className="text-base font-semibold text-[#0F172A]">Add Task</h3>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => setShowAddModal(false)}
                className="p-2 rounded-lg hover:bg-[#F4F6F9] text-[#64748B] cursor-pointer disabled:opacity-40"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAddItem} className="space-y-3.5 text-xs">
              <div>
                <label className="font-medium text-[#334155] block mb-1">Title *</label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Data Structures Quiz"
                  className="w-full h-10 px-3 rounded-xl bg-[#F8FAFC] border border-[#DCE4EF] text-sm text-[#0F172A] focus:bg-white focus:outline-none focus:border-[#0284C7]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-medium text-[#334155] block mb-1">Type</label>
                  <select
                    value={type}
                    onChange={(e) => setType(e.target.value as ScheduleItemType)}
                    className="w-full h-10 px-3 rounded-xl bg-[#F8FAFC] border border-[#DCE4EF] text-[#0F172A] focus:bg-white focus:outline-none focus:border-[#0284C7]"
                  >
                    <option value="quiz">Quiz</option>
                    <option value="assignment">Assignment</option>
                    <option value="exam">Exam</option>
                  </select>
                </div>
                <div>
                  <label className="font-medium text-[#334155] block mb-1">Date *</label>
                  <input
                    type="date"
                    required
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl bg-[#F8FAFC] border border-[#DCE4EF] text-[#0F172A] focus:bg-white focus:outline-none focus:border-[#0284C7]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-medium text-[#334155] block mb-1">Start Time</label>
                  <input
                    type="time"
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl bg-[#F8FAFC] border border-[#DCE4EF] text-[#0F172A] focus:bg-white focus:outline-none focus:border-[#0284C7]"
                  />
                </div>
                <div>
                  <label className="font-medium text-[#334155] block mb-1">End Time</label>
                  <input
                    type="time"
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl bg-[#F8FAFC] border border-[#DCE4EF] text-[#0F172A] focus:bg-white focus:outline-none focus:border-[#0284C7]"
                  />
                </div>
              </div>

              <div>
                <label className="font-medium text-[#334155] block mb-1">Room / Location</label>
                <input
                  type="text"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="7106 / 1B12 / Online"
                  className="w-full h-10 px-3 rounded-xl bg-[#F8FAFC] border border-[#DCE4EF] text-[#0F172A] font-mono focus:bg-white focus:outline-none focus:border-[#0284C7]"
                />
                {decodedLoc.isValid && (
                  <div className="text-[11px] text-[#047857] font-medium mt-1">
                    {decodedLoc.summaryEn}
                  </div>
                )}
              </div>

              <div>
                <label className="font-medium text-[#334155] block mb-1">Notes</label>
                <textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  rows={2}
                  className="w-full p-3 rounded-xl bg-[#F8FAFC] border border-[#DCE4EF] text-[#0F172A] focus:bg-white focus:outline-none focus:border-[#0284C7]"
                />
              </div>

              <div className="pt-3 border-t border-[#EEF2F6] flex justify-end gap-2">
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => setShowAddModal(false)}
                  className="h-10 px-4 rounded-xl bg-[#F4F6F9] hover:bg-[#E9EEF5] text-[#475569] font-medium cursor-pointer disabled:opacity-40"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={
                    isSubmitting || parseTimeToMinutes(endTime) <= parseTimeToMinutes(startTime)
                  }
                  className="h-10 px-5 rounded-xl bg-[#0F1F38] hover:bg-[#192F52] text-white font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Saving...</span>
                    </>
                  ) : (
                    <span>Save Task</span>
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
