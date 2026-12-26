'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { useStore } from '@/lib/store';
import {
  decodeAsuClassroom,
  estimateWalkingMinutesToBuilding,
  findAsuBuilding,
  formatDistance,
  formatMinutesToHours,
  formatTime12h,
  getNextScheduledCourse,
  isInsideAsuCampus,
  ASU_CAMPUS_MAPS_URL,
} from '@/lib/asu-campus';
import {
  Navigation,
  MapPin,
  ArrowRight,
  LocateFixed,
  ExternalLink,
  Sun,
  CloudSun,
  CloudRain,
  Cloud,
} from 'lucide-react';

export function CampusModeCard() {
  const {
    courses,
    setActiveView,
    userCoordinates,
    locationPermissionStatus,
    requestLocationAccess,
    simulatedLocation,
    walkingSpeed,
    campusWeather,
    t,
  } = useStore();

  const [nowMs, setNowMs] = useState<number>(0);

  useEffect(() => {
    const t0 = setTimeout(() => setNowMs(Date.now()), 0);
    const interval = setInterval(() => setNowMs(Date.now()), 30000);
    return () => {
      clearTimeout(t0);
      clearInterval(interval);
    };
  }, []);

  const nextSchedule = useMemo(() => {
    if (!courses || courses.length === 0 || !nowMs) return null;
    return getNextScheduledCourse(courses, new Date(nowMs));
  }, [courses, nowMs]);

  const nextCourse = nextSchedule?.course || (courses && courses.length > 0 ? courses[0] : null);
  const minsUntilClass = nextSchedule ? nextSchedule.minutesUntilStart : 0;

  const decodedRoom = nextCourse ? decodeAsuClassroom(nextCourse.classroom) : null;
  const targetBuildingCode = decodedRoom?.isValid ? decodedRoom.buildingCode : '1';
  const targetBuilding = findAsuBuilding(targetBuildingCode);

  const walkInfo = estimateWalkingMinutesToBuilding(
    userCoordinates,
    simulatedLocation,
    targetBuildingCode,
    walkingSpeed
  );

  const campusCheck = userCoordinates
    ? isInsideAsuCampus(userCoordinates.lat, userCoordinates.lng)
    : null;
  const isInsideCampus = Boolean(campusCheck?.inside);

  let arrivalStatus: 'ON TIME' | 'TIGHT' | 'LATE' = 'ON TIME';
  if (nextSchedule?.isOngoing) {
    arrivalStatus = 'LATE';
  } else if (nextSchedule && nextSchedule.dayOffset === 0) {
    if (minsUntilClass < walkInfo.minutes) {
      arrivalStatus = 'LATE';
    } else if (minsUntilClass <= walkInfo.minutes + 3) {
      arrivalStatus = 'TIGHT';
    }
  }

  const statusTextColor =
    arrivalStatus === 'ON TIME'
      ? 'text-[#047857]'
      : arrivalStatus === 'TIGHT'
      ? 'text-[#B45309]'
      : nextSchedule?.isOngoing
      ? 'text-[#0284C7]'
      : 'text-[#BE123C]';

  const statusText =
    arrivalStatus === 'LATE' && nextSchedule?.isOngoing
      ? 'In Progress'
      : arrivalStatus === 'ON TIME'
      ? t.status.onTime
      : arrivalStatus === 'TIGHT'
      ? t.status.tight
      : t.status.late;

  const WeatherIcon =
    (campusWeather.weatherCode ?? 0) >= 51
      ? CloudRain
      : (campusWeather.weatherCode ?? 0) === 3
      ? Cloud
      : (campusWeather.weatherCode ?? 0) >= 1
      ? CloudSun
      : Sun;

  return (
    <motion.section
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.24 }}
      className="bg-white rounded-2xl border border-[#E5EAF1] p-6 sm:p-7 space-y-6"
    >
      {/* Top Row: Simple Label + Weather & Status */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 text-xs">
          <span className="font-semibold text-[#0284C7]">
            {isInsideCampus ? 'On Campus' : t.campusMode.nextClass}
          </span>
          <span className="text-[#CBD5E1]" aria-hidden="true">·</span>
          {campusCheck ? (
            <span className="text-[#64748B]">
              {campusCheck.inside
                ? `Near Building ${campusCheck.nearestBuilding.code}`
                : `${(campusCheck.distanceFromCenterMeters / 1000).toFixed(1)} km away`}
            </span>
          ) : (
            <button
              onClick={requestLocationAccess}
              className="inline-flex items-center gap-1 font-medium text-[#64748B] hover:text-[#0284C7] cursor-pointer transition-colors"
            >
              <LocateFixed className="w-3.5 h-3.5" />
              <span>{locationPermissionStatus === 'granted' ? 'Refresh GPS' : 'Enable GPS'}</span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-4 text-xs">
          <span
            className="hidden sm:inline-flex items-center gap-1.5 text-[#64748B]"
            title={campusWeather.condition}
          >
            <WeatherIcon className="w-3.5 h-3.5 text-[#64748B]" />
            <span className="font-mono tabular-nums font-medium text-[#0F172A]">
              {campusWeather.temperatureC}°C
            </span>
          </span>

          {nextCourse && (
            <span className={`font-semibold ${statusTextColor}`}>{statusText}</span>
          )}
        </div>
      </div>

      {/* Main Class Focus */}
      {!nextCourse ? (
        <div className="py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <p className="text-sm text-[#475569]">
            Add your courses to see your next lecture and walking time.
          </p>
          <button
            onClick={() => setActiveView('courses')}
            className="px-5 h-10 rounded-xl bg-[#0F1F38] hover:bg-[#192F52] text-white font-semibold text-xs cursor-pointer transition-colors self-start sm:self-auto"
          >
            Add Courses
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-end">
          <div className="lg:col-span-6 space-y-2">
            <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-[#0F172A] leading-snug">
              {nextCourse.courseName}
            </h2>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#64748B]">
              <span className="font-mono tabular-nums text-[#334155]">
                {nextSchedule ? `${nextSchedule.dayLabel} · ` : ''}
                {formatTime12h(nextCourse.startTime)} – {formatTime12h(nextCourse.endTime)}
              </span>
              <span className="inline-flex items-center gap-1 text-[#334155]">
                <MapPin className="w-3.5 h-3.5 text-[#0284C7] shrink-0" />
                <span>
                  Room {nextCourse.classroom}
                  {decodedRoom?.isValid ? ` · ${decodedRoom.buildingNameEn}` : ''}
                </span>
              </span>
            </div>
          </div>

          <div className="lg:col-span-6 grid grid-cols-3 divide-x divide-[#EEF2F6]">
            <div className="pr-2 sm:px-4 first:pl-0 min-w-0">
              <div className="text-[11px] sm:text-xs text-[#64748B] leading-tight">
                {nextSchedule?.isOngoing ? 'Ends in' : t.campusMode.startsIn}
              </div>
              <div className="text-base sm:text-2xl font-bold font-mono tabular-nums text-[#0F172A] mt-0.5 break-words">
                {!nowMs || !nextSchedule
                  ? '—'
                  : nextSchedule.isOngoing
                  ? formatMinutesToHours(nextSchedule.minutesRemaining)
                  : formatMinutesToHours(minsUntilClass)}
              </div>
            </div>

            <div className="px-2 sm:px-4 min-w-0">
              <div className="text-[11px] sm:text-xs text-[#64748B] leading-tight">Distance</div>
              <div className="text-base sm:text-2xl font-bold font-mono tabular-nums text-[#0F172A] mt-0.5 break-words">
                {formatDistance(walkInfo.meters)}
              </div>
            </div>

            <div className="pl-2 sm:px-4 min-w-0">
              <div className="text-[11px] sm:text-xs text-[#64748B] leading-tight">Walk time</div>
              <div className="text-base sm:text-2xl font-bold font-mono tabular-nums text-[#0F172A] mt-0.5 break-words">
                ~{formatMinutesToHours(walkInfo.minutes)}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Footer Actions */}
      <div className="pt-4 border-t border-[#EEF2F6] flex flex-wrap items-center justify-between gap-3">
        <a
          href={targetBuilding?.mapsUrl || ASU_CAMPUS_MAPS_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="text-xs font-medium text-[#64748B] hover:text-[#0284C7] inline-flex items-center gap-1.5 transition-colors"
        >
          <Navigation className="w-3.5 h-3.5" />
          <span>Google Maps</span>
          <ExternalLink className="w-3 h-3" />
        </a>

        <button
          onClick={() => setActiveView('campus-mode')}
          className="w-full sm:w-auto h-10 px-5 rounded-xl bg-[#0F1F38] hover:bg-[#192F52] text-white font-semibold text-xs inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
        >
          <span>Open Campus Map</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </motion.section>
  );
}
