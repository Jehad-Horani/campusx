'use client';

import React from 'react';
import { useStore } from '@/lib/store';
import { ExternalCourseItem } from '@/types/campusx';
import {
  BookOpen,
  RefreshCw,
  ExternalLink,
  Clock,
  Loader2,
  ArrowRight,
  GraduationCap,
} from 'lucide-react';

function RecommendationItemCard({
  item,
  accent,
}: {
  item: ExternalCourseItem;
  accent: 'during' | 'after';
}) {
  return (
    <article className="p-4 rounded-xl bg-[#F8FAFC] border border-[#E5EAF1] flex flex-col justify-between gap-3 transition-colors hover:border-[#CBD5E1]">
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <span
            className={`px-2 py-0.5 rounded-md text-[11px] font-semibold leading-snug break-words border ${
              accent === 'during'
                ? 'bg-[#F0F9FF] text-[#0369A1] border-[#BAE6FD]'
                : 'bg-white text-[#334155] border-[#DCE4EF]'
            }`}
          >
            {item.provider}
          </span>
          {item.level && (
            <span className="px-2 py-0.5 rounded-md bg-white border border-[#E5EAF1] text-[11px] font-medium text-[#475569]">
              {item.level}
            </span>
          )}
        </div>

        <h4 className="text-[15px] font-bold text-[#0F172A] leading-snug break-words">
          {item.title}
        </h4>

        <p className="text-xs text-[#475569] leading-relaxed break-words">{item.reason}</p>
      </div>

      <div className="pt-3 border-t border-[#E5EAF1] flex items-center justify-between gap-3">
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#64748B] min-w-0">
          <Clock className="w-3.5 h-3.5 text-[#0284C7] shrink-0" />
          <span className="break-words">{item.duration}</span>
        </span>

        <a
          href={item.url}
          target="_blank"
          rel="noopener noreferrer"
          className="h-8 px-3.5 rounded-lg bg-[#0F1F38] hover:bg-[#192F52] text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 transition-colors"
        >
          <span>Open</span>
          <ExternalLink className="w-3.5 h-3.5" />
        </a>
      </div>
    </article>
  );
}

export function RecommendedCoursesView() {
  const {
    courses,
    courseRecommendations,
    isLoadingRecommendations,
    refreshCourseRecommendations,
    setActiveView,
  } = useStore();

  const matchingRecommendations = courseRecommendations.filter((group) =>
    courses.some(
      (c) => c.courseName.trim().toLowerCase() === group.courseName.trim().toLowerCase()
    )
  );

  return (
    <div className="space-y-6">
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-[#0F172A] tracking-tight">
            Recommended Courses
          </h2>
          <p className="text-sm text-[#64748B] mt-0.5">
            External learning links matched to your enrolled courses.
          </p>
        </div>

        <button
          type="button"
          onClick={() => refreshCourseRecommendations()}
          disabled={isLoadingRecommendations || courses.length === 0}
          className="h-10 px-4 rounded-xl bg-[#0F1F38] hover:bg-[#192F52] disabled:opacity-45 disabled:cursor-not-allowed text-white font-semibold text-xs inline-flex items-center gap-2 shrink-0 cursor-pointer transition-colors self-start sm:self-auto"
        >
          {isLoadingRecommendations ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <RefreshCw className="w-3.5 h-3.5" />
          )}
          <span>{isLoadingRecommendations ? 'Refreshing...' : 'Refresh'}</span>
        </button>
      </header>

      {courses.length === 0 ? (
        <div className="bg-white rounded-2xl border border-[#E5EAF1] p-10 text-center space-y-3">
          <BookOpen className="w-7 h-7 text-[#94A3B8] mx-auto" />
          <div className="text-sm font-semibold text-[#0F172A]">No courses enrolled yet</div>
          <p className="text-xs text-[#64748B] max-w-sm mx-auto">
            Add your courses first to get tailored learning links.
          </p>
          <button
            type="button"
            onClick={() => setActiveView('courses')}
            className="px-4 h-9 rounded-xl bg-[#0F1F38] hover:bg-[#192F52] text-white font-semibold text-xs inline-flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <span>Manage Courses</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      ) : isLoadingRecommendations && matchingRecommendations.length === 0 ? (
        <div className="bg-white rounded-2xl border border-[#E5EAF1] p-12 text-center space-y-3">
          <Loader2 className="w-6 h-6 text-[#0284C7] animate-spin mx-auto" />
          <p className="text-sm text-[#475569]">Finding learning resources for your courses...</p>
        </div>
      ) : (
        <div className="space-y-6">
          {matchingRecommendations.map((group, idx) => {
            const totalCount = group.duringSemester.length + group.postSemester.length;
            return (
              <section
                key={`${group.courseName}-${idx}`}
                className="bg-white rounded-2xl border border-[#E5EAF1] overflow-hidden"
              >
                <div className="bg-[#F8FAFC] border-b border-[#E5EAF1] px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-[#0F1F38] text-white flex items-center justify-center shrink-0">
                      <GraduationCap className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-base sm:text-lg font-bold text-[#0F172A] capitalize leading-snug break-words">
                        {group.courseName}
                      </h3>
                      {group.courseCode && (
                        <div className="font-mono text-xs text-[#64748B]">{group.courseCode}</div>
                      )}
                    </div>
                  </div>
                  <span className="text-xs font-medium text-[#475569] bg-white border border-[#E5EAF1] px-2.5 py-1 rounded-lg shrink-0">
                    {totalCount} {totalCount === 1 ? 'course' : 'courses'}
                  </span>
                </div>

                <div className="p-4 sm:p-6 grid grid-cols-1 lg:grid-cols-2 gap-6">
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2 pb-1">
                      <span className="text-xs font-bold uppercase tracking-wider text-[#0284C7]">
                        During Semester
                      </span>
                      <span className="text-[11px] font-mono text-[#64748B]">
                        {group.duringSemester.length}
                      </span>
                    </div>
                    <div className="space-y-3">
                      {group.duringSemester.map((item, i) => (
                        <RecommendationItemCard key={i} item={item} accent="during" />
                      ))}
                    </div>
                  </div>

                  <div className="space-y-3 pt-4 border-t border-[#EEF2F6] lg:pt-0 lg:border-t-0">
                    <div className="flex items-center justify-between gap-2 pb-1">
                      <span className="text-xs font-bold uppercase tracking-wider text-[#0F172A]">
                        After Semester
                      </span>
                      <span className="text-[11px] font-mono text-[#64748B]">
                        {group.postSemester.length}
                      </span>
                    </div>
                    <div className="space-y-3">
                      {group.postSemester.map((item, i) => (
                        <RecommendationItemCard key={i} item={item} accent="after" />
                      ))}
                    </div>
                  </div>
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
