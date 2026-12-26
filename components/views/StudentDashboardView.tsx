'use client';

import React, { useState, useEffect } from 'react';
import { useStore } from '@/lib/store';
import { ScheduleItem, ScheduleItemType } from '@/types/campusx';
import {
  decodeAsuClassroom,
  formatTime12h,
  parseTimeToMinutes,
} from '@/lib/asu-campus';
import { CampusModeCard } from '@/components/CampusModeCard';
import {
  ArrowRight,
  Bell,
  LocateFixed,
  Plus,
  Trash2,
  X,
  Loader2,
  HeartHandshake,
} from 'lucide-react';

export function StudentDashboardView() {
  const {
    student,
    courses,
    schedule,
    addScheduleItem,
    deleteScheduleItem,
    courseRecommendations,
    announcements,
    setActiveView,
    locationPermissionStatus,
    requestLocationAccess,
    notificationPrefs,
    requestNotificationPermission,
    t,
  } = useStore();

  const [nowMs, setNowMs] = useState<number>(0);

  // Quick Task / Quiz Modal
  const [showQuickTaskModal, setShowQuickTaskModal] = useState(false);
  const [taskTitle, setTaskTitle] = useState('');
  const [taskType, setTaskType] = useState<ScheduleItemType>('quiz');
  const [taskDate, setTaskDate] = useState('');
  const [taskTime, setTaskTime] = useState('12:00');
  const [taskLocation, setTaskLocation] = useState('1104');
  const [isSubmittingTask, setIsSubmittingTask] = useState(false);
  const [deletingTaskId, setDeletingTaskId] = useState<string | null>(null);

  useEffect(() => {
    const syncTime = () => {
      const now = Date.now();
      setNowMs(now);
      setTaskDate((prev) => prev || new Date(now + 24 * 60 * 60 * 1000).toISOString().split('T')[0]);
    };
    const t0 = setTimeout(syncTime, 0);
    const interval = setInterval(syncTime, 60000);
    return () => {
      clearTimeout(t0);
      clearInterval(interval);
    };
  }, []);

  const todayStr = nowMs
    ? new Date(nowMs).toLocaleDateString('en-US', {
        weekday: 'long',
        month: 'long',
        day: 'numeric',
      })
    : '';

  const upcomingTasks = schedule.filter((item) => item.type !== 'class');

  const todayCode = nowMs
    ? ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][new Date(nowMs).getDay()]
    : '';
  const todayCoursesFiltered = todayCode
    ? courses.filter((c) => c.days.length === 0 || c.days.includes(todayCode))
    : courses;
  const todayLectures = (todayCoursesFiltered.length > 0 ? todayCoursesFiltered : courses)
    .slice()
    .sort((a, b) => parseTimeToMinutes(a.startTime) - parseTimeToMinutes(b.startTime))
    .slice(0, 5);

  const handleQuickTaskSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmittingTask || !taskTitle.trim()) return;

    const dec = decodeAsuClassroom(taskLocation);
    const effectiveDate = taskDate || new Date().toISOString().split('T')[0];
    const dueIso = new Date(`${effectiveDate}T${taskTime}:00`).toISOString();

    setIsSubmittingTask(true);
    try {
      await addScheduleItem({
        scheduleId: `tsk_${Date.now()}`,
        courseId: courses[0]?.courseId || 'custom',
        courseCode: courses[0]?.courseCode || '',
        title: taskTitle.trim(),
        date: effectiveDate,
        dueDateTime: dueIso,
        startTime: taskTime,
        endTime: taskTime,
        location: taskLocation.trim() || 'ASU',
        building: dec.isValid ? dec.buildingNameEn : 'ASU Campus',
        type: taskType,
        status: 'upcoming',
      });

      setShowQuickTaskModal(false);
      setTaskTitle('');
    } finally {
      setIsSubmittingTask(false);
    }
  };

  const handleDeleteTask = async (id: string) => {
    if (deletingTaskId === id) return;
    setDeletingTaskId(id);
    try {
      await deleteScheduleItem(id);
    } finally {
      setDeletingTaskId(null);
    }
  };

  const formatCountdown = (dueIso?: string) => {
    if (!dueIso || !nowMs) return '';
    const diffHours = Math.max(0, Math.round((new Date(dueIso).getTime() - nowMs) / (1000 * 60 * 60)));
    if (diffHours < 24) return `in ${diffHours}h`;
    return `in ${Math.floor(diffHours / 24)}d`;
  };

  const alertsConfigured =
    notificationPrefs.permissionStatus === 'granted' || Boolean(notificationPrefs.inAppAlertsEnabled);
  const showPermissionsBar = locationPermissionStatus !== 'granted' || !alertsConfigured;

  const matchedRecommendations = courseRecommendations.filter((g) =>
    courses.some((c) => c.courseName.trim().toLowerCase() === g.courseName.trim().toLowerCase())
  );

  return (
    <div className="space-y-6">
      {/* Simple, Calm Header */}
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
        <div>
          <h2 className="text-2xl sm:text-3xl font-bold text-[#0F172A] tracking-tight">
            {t.dashboard.greetingMorning}, {student.fullName.split(' ')[0]}
          </h2>
          {todayStr && <p className="text-sm text-[#64748B] mt-0.5">{todayStr}</p>}
        </div>

        {showPermissionsBar && (
          <div className="flex flex-wrap items-center gap-3 text-xs">
            {locationPermissionStatus !== 'granted' && (
              <button
                onClick={requestLocationAccess}
                className="font-medium text-[#0284C7] hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                <LocateFixed className="w-3.5 h-3.5" />
                <span>Enable GPS</span>
              </button>
            )}
            {!alertsConfigured && (
              <button
                onClick={requestNotificationPermission}
                className="font-medium text-[#475569] hover:text-[#0F172A] inline-flex items-center gap-1 cursor-pointer"
              >
                <Bell className="w-3.5 h-3.5" />
                <span>Enable Reminders</span>
              </button>
            )}
          </div>
        )}
      </header>

      {/* Primary Focus Card: Next Class */}
      <CampusModeCard />

      {/* Clear Two-Column Section Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Main Column: Today's Classes + Upcoming Tasks */}
        <div className="lg:col-span-7 space-y-6">
          {/* Today's Classes */}
          <section className="bg-white rounded-2xl border border-[#E5EAF1] p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-semibold text-[#0F172A]">Today&apos;s Classes</h3>
              <button
                onClick={() => setActiveView('courses')}
                className="text-xs font-medium text-[#0284C7] hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                <span>All courses</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {todayLectures.length === 0 ? (
              <div className="py-4 text-sm text-[#64748B] flex items-center justify-between gap-3">
                <span>No classes scheduled today.</span>
                <button
                  onClick={() => setActiveView('courses')}
                  className="text-xs font-semibold text-[#0284C7] hover:underline cursor-pointer shrink-0"
                >
                  + Add course
                </button>
              </div>
            ) : (
              <div className="divide-y divide-[#EEF2F6]">
                {todayLectures.map((c) => (
                  <div
                    key={c.courseId}
                    className="py-3.5 first:pt-1 last:pb-1 flex items-center justify-between gap-4"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-[#0F172A] leading-snug break-words">
                        {c.courseName}
                      </div>
                      <div className="text-xs text-[#64748B] mt-0.5 leading-snug break-words">
                        Room {c.classroom}
                      </div>
                    </div>
                    <div className="text-xs font-mono tabular-nums text-[#334155] shrink-0">
                      {formatTime12h(c.startTime)}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Upcoming Tasks */}
          <section className="bg-white rounded-2xl border border-[#E5EAF1] p-6">
            <div className="flex items-center justify-between mb-4 gap-3">
              <h3 className="text-base font-semibold text-[#0F172A]">Upcoming Tasks</h3>
              <button
                onClick={() => setShowQuickTaskModal(true)}
                className="h-8 px-3 rounded-lg bg-[#0F1F38] hover:bg-[#192F52] text-white font-medium text-xs inline-flex items-center gap-1.5 cursor-pointer transition-colors shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add</span>
              </button>
            </div>

            {upcomingTasks.length === 0 ? (
              <p className="text-sm text-[#64748B] py-3">
                No upcoming quizzes or assignments.
              </p>
            ) : (
              <div className="divide-y divide-[#EEF2F6]">
                {upcomingTasks.slice(0, 5).map((item: ScheduleItem) => {
                  const isDeleting = deletingTaskId === item.scheduleId;
                  return (
                    <div
                      key={item.scheduleId}
                      className="py-3.5 first:pt-1 last:pb-1 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-[#0F172A] leading-snug break-words">
                          {item.title}
                        </div>
                        <div className="text-xs text-[#64748B] mt-0.5 flex flex-wrap items-center gap-2">
                          <span className="capitalize">{item.type}</span>
                          <span>·</span>
                          <span className="font-mono tabular-nums">{item.date}</span>
                          {item.dueDateTime && (
                            <>
                              <span>·</span>
                              <span className="text-[#0284C7] font-medium font-mono tabular-nums">
                                {formatCountdown(item.dueDateTime)}
                              </span>
                            </>
                          )}
                        </div>
                      </div>

                      <button
                        onClick={() => handleDeleteTask(item.scheduleId)}
                        disabled={isDeleting}
                        className="p-2 rounded-lg hover:bg-[#F8FAFC] text-[#94A3B8] hover:text-[#BE123C] cursor-pointer shrink-0 disabled:opacity-50 transition-colors"
                        aria-label="Delete task"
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
            )}

            <div className="pt-4 mt-2 border-t border-[#EEF2F6]">
              <button
                onClick={() => setActiveView('schedule')}
                className="text-xs font-medium text-[#0284C7] hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                <span>View full schedule</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </section>
        </div>

        {/* Side Column: Wellbeing + Recommendations + Announcements */}
        <div className="lg:col-span-5 space-y-6">
          {/* Wellbeing Support */}
          <section className="bg-white rounded-2xl border border-[#E5EAF1] p-6 space-y-3">
            <div className="flex items-center gap-2 text-[#0F172A]">
              <HeartHandshake className="w-4 h-4 text-[#0284C7]" />
              <h3 className="text-base font-semibold">Wellbeing Support</h3>
            </div>
            <p className="text-sm text-[#475569] leading-relaxed">
              Private chat in Arabic &amp; English, calming tools, and confidential counselor help.
            </p>
            <button
              type="button"
              onClick={() => setActiveView('mental-health')}
              className="h-9 px-4 rounded-xl bg-[#0F1F38] hover:bg-[#192F52] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <span>Open Wellbeing</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </section>

          {/* Recommended Courses */}
          <section className="bg-white rounded-2xl border border-[#E5EAF1] p-6">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-base font-semibold text-[#0F172A]">Recommended Courses</h3>
              <button
                onClick={() => setActiveView('recommended-courses')}
                className="text-xs font-medium text-[#0284C7] hover:underline cursor-pointer"
              >
                See all
              </button>
            </div>

            {matchedRecommendations.length === 0 ? (
              <p className="text-sm text-[#64748B]">
                Add your courses to get tailored learning links.
              </p>
            ) : (
              <div className="divide-y divide-[#EEF2F6]">
                {matchedRecommendations.slice(0, 2).map((group, idx) => (
                  <button
                    key={`${group.courseName}-${idx}`}
                    type="button"
                    onClick={() => setActiveView('recommended-courses')}
                    className="w-full py-3 first:pt-1 last:pb-1 text-start hover:text-[#0284C7] transition-colors cursor-pointer"
                  >
                    <div className="text-sm font-medium text-[#0F172A] leading-snug break-words">
                      {group.courseName}
                    </div>
                    {group.duringSemester[0] && (
                      <div className="text-xs text-[#64748B] leading-snug break-words mt-0.5">
                        {group.duringSemester[0].title}
                      </div>
                    )}
                  </button>
                ))}
              </div>
            )}
          </section>

          {/* University Announcements */}
          <section className="bg-white rounded-2xl border border-[#E5EAF1] p-6">
            <h3 className="text-base font-semibold text-[#0F172A] mb-3">Announcements</h3>
            <div className="divide-y divide-[#EEF2F6]">
              {announcements.slice(0, 3).map((anc) => (
                <article key={anc.announcementId} className="py-3 first:pt-1 last:pb-1">
                  <h4 className="text-sm font-medium text-[#0F172A]">{anc.title}</h4>
                  <p className="text-xs text-[#64748B] line-clamp-2 mt-1 leading-relaxed">
                    {anc.content}
                  </p>
                </article>
              ))}
            </div>
          </section>
        </div>
      </div>

      {/* Quick Add Quiz / Assignment Modal */}
      {showQuickTaskModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0F172A]/40 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl bg-white border border-[#E5EAF1] p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between pb-3 border-b border-[#EEF2F6]">
              <h3 className="text-base font-semibold text-[#0F172A]">Add Task</h3>
              <button
                type="button"
                disabled={isSubmittingTask}
                onClick={() => setShowQuickTaskModal(false)}
                className="p-1.5 rounded-lg hover:bg-[#F4F6F9] text-[#64748B] hover:text-[#0F172A] cursor-pointer disabled:opacity-40"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleQuickTaskSubmit} className="space-y-3.5 text-xs">
              <div>
                <label className="font-medium text-[#334155] block mb-1">Title *</label>
                <input
                  type="text"
                  required
                  value={taskTitle}
                  onChange={(e) => setTaskTitle(e.target.value)}
                  placeholder="e.g. Database Lab Quiz"
                  className="w-full h-10 px-3 rounded-xl bg-[#F8FAFC] border border-[#DCE4EF] text-[#0F172A] placeholder-[#94A3B8] focus:bg-white focus:outline-none focus:border-[#0284C7]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-medium text-[#334155] block mb-1">Type</label>
                  <select
                    value={taskType}
                    onChange={(e) => setTaskType(e.target.value as ScheduleItemType)}
                    className="w-full h-10 px-3 rounded-xl bg-[#F8FAFC] border border-[#DCE4EF] text-[#0F172A] focus:bg-white focus:outline-none focus:border-[#0284C7]"
                  >
                    <option value="quiz">Quiz</option>
                    <option value="assignment">Assignment</option>
                    <option value="exam">Exam</option>
                  </select>
                </div>
                <div>
                  <label className="font-medium text-[#334155] block mb-1">Room</label>
                  <input
                    type="text"
                    value={taskLocation}
                    onChange={(e) => setTaskLocation(e.target.value)}
                    placeholder="7106 / Online"
                    className="w-full h-10 px-3 rounded-xl bg-[#F8FAFC] border border-[#DCE4EF] text-[#0F172A] placeholder-[#94A3B8] focus:bg-white focus:outline-none focus:border-[#0284C7]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-medium text-[#334155] block mb-1">Due Date</label>
                  <input
                    type="date"
                    required
                    value={taskDate}
                    onChange={(e) => setTaskDate(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl bg-[#F8FAFC] border border-[#DCE4EF] text-[#0F172A] focus:bg-white focus:outline-none focus:border-[#0284C7]"
                  />
                </div>
                <div>
                  <label className="font-medium text-[#334155] block mb-1">Due Time</label>
                  <input
                    type="time"
                    required
                    value={taskTime}
                    onChange={(e) => setTaskTime(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl bg-[#F8FAFC] border border-[#DCE4EF] text-[#0F172A] focus:bg-white focus:outline-none focus:border-[#0284C7]"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={isSubmittingTask}
                className="w-full h-10 rounded-xl bg-[#0F1F38] hover:bg-[#192F52] text-white font-semibold text-xs flex items-center justify-center gap-2 cursor-pointer disabled:opacity-55 transition-colors"
              >
                {isSubmittingTask ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Saving...</span>
                  </>
                ) : (
                  <span>Save Task</span>
                )}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
