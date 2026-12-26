'use client';

import React, { useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { useStore } from '@/lib/store';
import {
  ASU_AERIAL_MAP_IMAGE,
  ASU_BUILDINGS,
  ASU_CAMPUS_MAPS_URL,
  AsuBuilding,
  decodeAsuClassroom,
  estimateWalkingMinutesToBuilding,
  findAsuBuilding,
  formatDistance,
  formatMinutesToHours,
  formatTime12h,
  getNextScheduledCourse,
  isInsideAsuCampus,
  projectGpsToMapXY,
} from '@/lib/asu-campus';
import {
  Navigation,
  MapPin,
  Clock,
  Footprints,
  Search,
  LocateFixed,
  ExternalLink,
  Layers,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Route,
  Sun,
  Moon,
  CloudSun,
  Cloud,
  CloudRain,
  CloudLightning,
  CloudFog,
  Snowflake,
  Droplets,
  Wind,
  RefreshCw,
  CheckCircle2,
} from 'lucide-react';

type CategoryFilter = 'all' | AsuBuilding['category'];

const SAMPLE_ROOM_CODES = ['7106', '1B12', '14203', '21105', 'G/B12'];

function WeatherStatusIcon({
  code,
  isDay,
  className,
}: {
  code?: number;
  isDay?: boolean;
  className?: string;
}) {
  if (typeof code !== 'number') return <CloudSun className={className} />;
  if (code >= 95) return <CloudLightning className={className} />;
  if (code >= 71 && code <= 77) return <Snowflake className={className} />;
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) return <CloudRain className={className} />;
  if (code === 45 || code === 48) return <CloudFog className={className} />;
  if (code === 3) return <Cloud className={className} />;
  if (code === 1 || code === 2) return <CloudSun className={className} />;
  return isDay === false ? <Moon className={className} /> : <Sun className={className} />;
}

export function CampusModeView() {
  const {
    courses,
    schedule,
    userCoordinates,
    locationPermissionStatus,
    requestLocationAccess,
    simulatedLocation,
    setSimulatedLocation,
    walkingSpeed,
    setWalkingSpeed,
    campusWeather,
    refreshCampusWeather,
    t,
  } = useStore();

  const mapSectionRef = useRef<HTMLDivElement>(null);

  const [selectedBuildingCode, setSelectedBuildingCode] = useState<string>('1');
  const [roomQuery, setRoomQuery] = useState('7106');
  const [zoom, setZoom] = useState<number>(1);
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('all');
  const [buildingSearch, setBuildingSearch] = useState('');
  const [isRefreshingWeather, setIsRefreshingWeather] = useState(false);

  const [nowMs, setNowMs] = useState<number | null>(null);
  React.useEffect(() => {
    const t0 = setTimeout(() => setNowMs(Date.now()), 0);
    const interval = setInterval(() => setNowMs(Date.now()), 30000);
    return () => {
      clearTimeout(t0);
      clearInterval(interval);
    };
  }, []);

  const decodedQuery = decodeAsuClassroom(roomQuery);
  const nextScheduled = useMemo(
    () => (nowMs !== null ? getNextScheduledCourse(courses, new Date(nowMs)) : null),
    [courses, nowMs]
  );
  const nextCourse = nextScheduled?.course || courses[0];
  const nextDecoded = nextCourse ? decodeAsuClassroom(nextCourse.classroom) : null;
  const targetBldCode = nextDecoded?.isValid ? nextDecoded.buildingCode : '1';

  const campusCheck = userCoordinates
    ? isInsideAsuCampus(userCoordinates.lat, userCoordinates.lng)
    : null;
  const isInsideCampus = Boolean(campusCheck?.inside);

  const userMapPos = useMemo(() => {
    if (!userCoordinates || !campusCheck?.inside) return null;
    return projectGpsToMapXY(userCoordinates.lat, userCoordinates.lng);
  }, [userCoordinates, campusCheck]);

  const originBuilding = useMemo(() => {
    if (campusCheck?.inside && campusCheck.nearestBuilding) {
      return campusCheck.nearestBuilding;
    }
    return findAsuBuilding(simulatedLocation) || ASU_BUILDINGS[0];
  }, [campusCheck, simulatedLocation]);

  const selectedBuilding =
    ASU_BUILDINGS.find((b) => b.code === selectedBuildingCode) || ASU_BUILDINGS[0];

  const selectedWalkInfo = estimateWalkingMinutesToBuilding(
    userCoordinates,
    originBuilding.code,
    selectedBuilding.code,
    walkingSpeed
  );

  const nextClassWalkInfo = estimateWalkingMinutesToBuilding(
    userCoordinates,
    originBuilding.code,
    targetBldCode,
    walkingSpeed
  );

  const filteredBuildings = useMemo(() => {
    const q = buildingSearch.trim().toLowerCase();
    return ASU_BUILDINGS.filter((b) => {
      if (categoryFilter !== 'all' && b.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        b.code.toLowerCase().includes(q) ||
        b.nameEn.toLowerCase().includes(q) ||
        b.shortName.toLowerCase().includes(q) ||
        b.facilities.some((f) => f.toLowerCase().includes(q))
      );
    });
  }, [categoryFilter, buildingSearch]);

  const handleRoomInput = (value: string) => {
    setRoomQuery(value);
    const decoded = decodeAsuClassroom(value);
    if (decoded.isValid) {
      setSelectedBuildingCode(decoded.buildingCode);
    }
  };

  const focusBuildingOnMap = (code: string) => {
    setSelectedBuildingCode(code);
    mapSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleZoomIn = () => setZoom((z) => Math.min(2, Number((z + 0.5).toFixed(1))));
  const handleZoomOut = () => setZoom((z) => Math.max(1, Number((z - 0.5).toFixed(1))));

  const handleRefreshWeather = async () => {
    if (isRefreshingWeather) return;
    setIsRefreshingWeather(true);
    try {
      await refreshCampusWeather();
    } finally {
      setIsRefreshingWeather(false);
    }
  };

  const routeStartX = userMapPos ? userMapPos.mapX : originBuilding.mapX;
  const routeStartY = userMapPos ? userMapPos.mapY : originBuilding.mapY;
  const showWalkingRoute = userMapPos !== null || originBuilding.code !== selectedBuilding.code;

  return (
    <div className="space-y-6 pb-8 animate-in fade-in duration-200">
      {/* Clean Header */}
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h2 className="text-2xl font-bold text-[#0F172A] tracking-tight">
              {t.campusMode.title}
            </h2>
            {isInsideCampus && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-[#ECFDF5] text-[#047857] border border-[#A7F3D0] text-xs font-semibold">
                <CheckCircle2 className="w-3.5 h-3.5" />
                On Campus
              </span>
            )}
          </div>
          <p className="text-sm text-[#64748B] mt-0.5">{t.campusMode.subtitle}</p>
        </div>

        {/* Walking Pace Toggle */}
        <div className="flex items-center gap-1 bg-[#E9EEF5] p-1 rounded-xl text-xs self-start sm:self-auto">
          <span className="text-[#64748B] font-medium px-2.5">Pace</span>
          <button
            type="button"
            onClick={() => setWalkingSpeed('normal')}
            className={`px-3 py-1.5 rounded-lg font-medium transition-colors cursor-pointer ${
              walkingSpeed === 'normal'
                ? 'bg-white text-[#0F172A] font-semibold shadow-xs'
                : 'text-[#64748B] hover:text-[#0F172A]'
            }`}
          >
            Normal
          </button>
          <button
            type="button"
            onClick={() => setWalkingSpeed('brisk')}
            className={`px-3 py-1.5 rounded-lg font-medium transition-colors cursor-pointer ${
              walkingSpeed === 'brisk'
                ? 'bg-white text-[#0F172A] font-semibold shadow-xs'
                : 'text-[#64748B] hover:text-[#0F172A]'
            }`}
          >
            Brisk
          </button>
        </div>
      </header>

      {/* Real-Time ASU Campus Weather + Live Inside-Campus Banner */}
      <motion.div
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25 }}
        className={`relative overflow-hidden p-5 rounded-2xl border flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4 text-xs ${
          isInsideCampus
            ? 'bg-[#ECFDF5] border-[#A7F3D0]'
            : 'bg-white border-[#E2E8F0]'
        }`}
      >
        <div className="flex items-start sm:items-center gap-4">
          <div
            className={`w-14 h-14 rounded-2xl border flex flex-col items-center justify-center shrink-0 ${
              isInsideCampus
                ? 'bg-white border-[#A7F3D0] text-[#0F172A]'
                : 'bg-[#EEF3F9] border-[#E2E8F0] text-[#0F172A]'
            }`}
          >
            <WeatherStatusIcon
              code={campusWeather.weatherCode}
              isDay={campusWeather.isDay}
              className="w-5 h-5 text-[#0F172A] mb-0.5"
            />
            <span className="font-extrabold font-mono text-sm tabular-nums leading-none">
              {campusWeather.temperatureC}°C
            </span>
          </div>

          <div className="space-y-1">
            <div className="text-[#0F172A] font-bold flex flex-wrap items-center gap-2 text-xs sm:text-sm">
              <span>ASU Campus — Shafa Badran, Amman</span>
              <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-[#EEF3F9] text-[#0F172A] border border-[#E2E8F0]">
                {campusWeather.condition}
                {campusWeather.isLive ? ' · Live' : ''}
              </span>
              {campusCheck && (
                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-[10px] font-bold border ${
                    campusCheck.inside
                      ? 'bg-[#ECFDF5] text-[#047857] border-[#A7F3D0]'
                      : 'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]'
                  }`}
                >
                  {campusCheck.inside
                    ? 'Inside ASU Campus'
                    : `${(campusCheck.distanceFromCenterMeters / 1000).toFixed(2)} km away`}
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[#475569]">
              {typeof campusWeather.feelsLikeC === 'number' && (
                <span className="font-mono">Feels like {campusWeather.feelsLikeC}°C</span>
              )}
              {typeof campusWeather.humidity === 'number' && (
                <span className="inline-flex items-center gap-1">
                  <Droplets className="w-3 h-3 text-[#0F172A]" />
                  <span>{campusWeather.humidity}% humidity</span>
                </span>
              )}
              {typeof campusWeather.windKmh === 'number' && (
                <span className="inline-flex items-center gap-1">
                  <Wind className="w-3 h-3 text-[#0F172A]" />
                  <span>{campusWeather.windKmh} km/h wind</span>
                </span>
              )}
            </div>

            <p className="text-[#64748B] text-[11px]">
              {campusCheck
                ? campusCheck.inside
                  ? `Live position pinned on map · Nearest building: Bldg ${campusCheck.nearestBuilding.code} (${campusCheck.nearestBuilding.nameEn}, ${campusCheck.distanceToNearestBuildingMeters} m)`
                  : `Nearest ASU point: Bldg ${campusCheck.nearestBuilding.code} (${campusCheck.nearestBuilding.nameEn}) · ${campusWeather.advisory || ''}`
                : campusWeather.advisory ||
                  'Allow location access to pinpoint yourself on the ASU campus map and measure real walking distances.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleRefreshWeather}
            disabled={isRefreshingWeather}
            title="Refresh live weather"
            className="h-10 px-3 rounded-xl bg-[#F7F9FC] hover:bg-[#EEF3F9] text-[#0F172A] border border-[#DCE4EF] text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRefreshingWeather ? 'animate-spin' : ''}`} />
            <span>Weather</span>
          </button>
          <button
            type="button"
            onClick={requestLocationAccess}
            className="h-10 px-3.5 rounded-xl bg-[#0F1F38] hover:bg-[#192F52] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <LocateFixed className="w-3.5 h-3.5" />
            <span>{locationPermissionStatus === 'granted' ? 'Update GPS' : 'Detect My Location'}</span>
          </button>
          <a
            href={ASU_CAMPUS_MAPS_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="h-10 px-3.5 rounded-xl bg-white hover:bg-[#F7F9FC] text-[#0F172A] border border-[#DCE4EF] text-xs font-semibold flex items-center gap-1.5"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>Google Maps</span>
          </a>
        </div>
      </motion.div>

      {/* ASU CLASSROOM & BUILDING DECODER */}
      <div className="p-5 sm:p-6 rounded-2xl bg-white border border-[#E2E8F0] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div>
            <h2 className="text-base sm:text-lg font-extrabold text-[#0F172A] flex items-center gap-2">
              <Search className="w-4 h-4" />
              <span>ASU Classroom & Building Decoder</span>
            </h2>
            <p className="text-xs text-[#64748B] mt-0.5">
              Enter any ASU room code to decode its building, floor, and highlight it on the aerial campus map.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {SAMPLE_ROOM_CODES.map((sample) => (
              <button
                key={sample}
                type="button"
                onClick={() => handleRoomInput(sample)}
                className={`px-2.5 py-1 rounded-lg font-mono text-[11px] font-bold border transition-colors cursor-pointer ${
                  roomQuery.trim().toUpperCase() === sample
                    ? 'bg-[#0284C7] text-white border-[#0284C7]'
                    : 'bg-[#F7F9FC] text-[#475569] border-[#E2E8F0] hover:border-[#0284C7]/50'
                }`}
              >
                {sample}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-stretch">
          <div className="md:col-span-4 flex items-center">
            <input
              type="text"
              value={roomQuery}
              onChange={(e) => handleRoomInput(e.target.value)}
              placeholder="7106 / 1B12 / 14203 / 21105"
              className="w-full h-12 px-4 rounded-xl bg-[#F7F9FC] border border-[#DCE4EF] text-base font-mono font-bold text-[#0F172A] focus:outline-none focus:border-[#0284C7] focus:bg-white"
            />
          </div>

          <div className="md:col-span-8 grid grid-cols-2 sm:grid-cols-12 gap-2.5 text-center">
            <div className="col-span-2 sm:col-span-6 p-3 rounded-xl bg-[#F7F9FC] border border-[#E2E8F0] flex flex-col justify-center">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">
                Building
              </div>
              <div className="text-xs sm:text-sm font-bold text-[#0F172A] mt-1 leading-snug break-words">
                {decodedQuery.isValid
                  ? `${decodedQuery.buildingCode} · ${decodedQuery.buildingNameEn}`
                  : '—'}
              </div>
            </div>
            <div className="col-span-1 sm:col-span-3 p-3 rounded-xl bg-[#F7F9FC] border border-[#E2E8F0] flex flex-col justify-center">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">
                Floor
              </div>
              <div className="text-xs sm:text-sm font-bold text-[#0F172A] mt-1 leading-snug break-words">
                {decodedQuery.isValid ? decodedQuery.floorLabelEn : '—'}
              </div>
            </div>
            <div className="col-span-1 sm:col-span-3 p-3 rounded-xl bg-[#EEF3F9] border border-[#E2E8F0] flex flex-col justify-center">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-[#475569]">
                Room
              </div>
              <div className="text-sm sm:text-base font-mono font-extrabold text-[#0F172A] mt-1">
                {decodedQuery.isValid ? decodedQuery.roomNumber : '—'}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* INTERACTIVE AERIAL CAMPUS MAP + DIRECTORY */}
      <div ref={mapSectionRef} className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Interactive Aerial Map Card */}
        <div
          className={`lg:col-span-8 rounded-2xl p-4 sm:p-5 border space-y-4 bg-white ${
            isInsideCampus ? 'border-[#A7F3D0]' : 'border-[#E2E8F0]'
          }`}
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#E2E8F0]">
            <div>
              <h3 className="text-base font-bold text-[#0F172A] flex items-center gap-2">
                <MapPin className="w-4 h-4" />
                <span>{t.campusMode.campusMap}</span>
                {userMapPos && (
                  <span className="px-2 py-0.5 rounded-md bg-[#ECFDF5] border border-[#A7F3D0] text-[#047857] text-[10px] font-bold">
                    GPS Pinned Live
                  </span>
                )}
              </h3>
              <p className="text-xs text-[#64748B] mt-0.5">
                {userMapPos
                  ? 'Your live GPS position is shown on the map. Tap any building pin for walking route and distance.'
                  : 'Tap any numbered building pin on the ASU aerial view to inspect facilities and walking route.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {!userMapPos && (
                <select
                  value={simulatedLocation}
                  onChange={(e) => setSimulatedLocation(e.target.value)}
                  aria-label="Starting building"
                  className="h-9 px-3 rounded-xl bg-[#F7F9FC] border border-[#DCE4EF] text-xs text-[#0F172A] font-medium focus:outline-none focus:border-[#0284C7]"
                >
                  {ASU_BUILDINGS.map((b) => (
                    <option key={b.code} value={b.code}>
                      From: Bldg {b.code} ({b.shortName})
                    </option>
                  ))}
                </select>
              )}

              {/* Zoom Controls */}
              <div className="flex items-center gap-1 bg-[#F7F9FC] border border-[#E2E8F0] rounded-xl p-1">
                <button
                  type="button"
                  onClick={handleZoomOut}
                  disabled={zoom <= 1}
                  title="Zoom out"
                  className="w-7 h-7 rounded-lg flex items-center justify-center text-[#0F172A] hover:bg-[#EEF3F9] disabled:opacity-40 cursor-pointer"
                >
                  <ZoomOut className="w-3.5 h-3.5" />
                </button>
                <span className="px-1.5 text-[11px] font-mono font-bold text-[#0F172A] tabular-nums">
                  {zoom.toFixed(1)}x
                </span>
                <button
                  type="button"
                  onClick={handleZoomIn}
                  disabled={zoom >= 2}
                  title="Zoom in"
                  className="w-7 h-7 rounded-lg flex items-center justify-center text-[#0F172A] hover:bg-[#EEF3F9] disabled:opacity-40 cursor-pointer"
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                </button>
                {zoom > 1 && (
                  <button
                    type="button"
                    onClick={() => setZoom(1)}
                    title="Reset zoom"
                    className="w-7 h-7 rounded-lg flex items-center justify-center text-[#0F172A] hover:bg-[#EEF3F9] cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Aerial Image Viewport */}
          <div className="relative w-full rounded-xl bg-[#1A2433] border border-[#E2E8F0] overflow-auto max-h-[620px]">
            <div
              className="relative transition-[width] duration-200 ease-out"
              style={{ width: `${zoom * 100}%`, minWidth: '100%' }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={ASU_AERIAL_MAP_IMAGE}
                alt="Applied Science Private University Aerial Campus Map"
                className="w-full h-auto block select-none"
                draggable={false}
              />

              {/* Subtle scrim for pin legibility */}
              <div className="absolute inset-0 bg-gradient-to-t from-[#0F1E33]/25 via-transparent to-[#0F1E33]/15 pointer-events-none" />

              {/* Walking Route SVG Line */}
              {showWalkingRoute && (
                <svg
                  viewBox="0 0 100 100"
                  preserveAspectRatio="none"
                  className="absolute inset-0 w-full h-full pointer-events-none z-10"
                >
                  <line
                    x1={routeStartX}
                    y1={routeStartY}
                    x2={selectedBuilding.mapX}
                    y2={selectedBuilding.mapY}
                    stroke={userMapPos ? '#16A34A' : '#142B4A'}
                    strokeWidth="0.9"
                    strokeDasharray="1.8 1.2"
                    strokeLinecap="round"
                  />
                </svg>
              )}

              {/* Numbered Building Pins */}
              {ASU_BUILDINGS.map((b) => {
                const isSelected = selectedBuildingCode === b.code;
                const isOrigin = !userMapPos && originBuilding.code === b.code;
                const isNextLecture = nextDecoded?.buildingCode === b.code;

                return (
                  <button
                    key={b.code}
                    type="button"
                    onClick={() => setSelectedBuildingCode(b.code)}
                    style={{ top: `${b.mapY}%`, left: `${b.mapX}%` }}
                    title={`Bldg ${b.code} — ${b.nameEn}`}
                    className={`absolute -translate-x-1/2 -translate-y-1/2 transition-all cursor-pointer group focus:outline-none ${
                      isSelected ? 'z-30 scale-110' : isOrigin || isNextLecture ? 'z-20' : 'z-10 hover:z-20'
                    }`}
                  >
                    <div
                      className={`min-w-[28px] sm:min-w-[32px] h-7 sm:h-8 px-1.5 rounded-full flex items-center justify-center font-mono text-[11px] sm:text-xs font-black border-2 shadow-md transition-all ${
                        isSelected
                          ? 'bg-white text-[#0F172A] border-[#0284C7] ring-4 ring-white/50'
                          : isOrigin
                          ? 'bg-[#059669] text-white border-white'
                          : isNextLecture
                          ? 'bg-[#0284C7] text-white border-white'
                          : 'bg-[#0284C7]/95 text-white border-white hover:bg-[#0369A1]'
                      }`}
                    >
                      {b.code}
                    </div>

                    <div
                      className={`pointer-events-none absolute left-1/2 -translate-x-1/2 top-full mt-1 px-2 py-0.5 rounded-md bg-[#0284C7] text-[10px] font-bold text-white whitespace-nowrap shadow-md transition-opacity ${
                        isSelected ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                      }`}
                    >
                      {b.shortName}
                    </div>
                  </button>
                );
              })}

              {/* LIVE STUDENT GPS MARKER */}
              {userMapPos && (
                <div
                  style={{ top: `${userMapPos.mapY}%`, left: `${userMapPos.mapX}%` }}
                  className="absolute -translate-x-1/2 -translate-y-1/2 z-40 pointer-events-none"
                >
                  <motion.span
                    animate={{ scale: [1, 2.4], opacity: [0.7, 0] }}
                    transition={{ duration: 2, repeat: Infinity, ease: 'easeOut' }}
                    className="absolute inset-0 rounded-full bg-[#059669]"
                  />
                  <div className="relative w-5 h-5 rounded-full bg-[#059669] border-2 border-white shadow-lg flex items-center justify-center">
                    <span className="w-2 h-2 rounded-full bg-white" />
                  </div>
                  <div className="absolute left-1/2 -translate-x-1/2 bottom-full mb-1.5 px-2 py-0.5 rounded-md bg-[#059669] text-white font-extrabold text-[10px] whitespace-nowrap shadow-md">
                    YOU
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Map Legend & Route Summary Strip */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1 text-[11px] text-[#475569]">
            <div className="flex flex-wrap items-center gap-4">
              {userMapPos && (
                <div className="flex items-center gap-1.5 font-semibold text-[#047857]">
                  <span className="w-3 h-3 rounded-full bg-[#059669] border border-white inline-block" />
                  <span>Your Live GPS</span>
                </div>
              )}
              <div className="flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-full bg-white border-2 border-[#0284C7] inline-block" />
                <span>Selected</span>
              </div>
              {!userMapPos && (
                <div className="flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded-full bg-[#059669] inline-block" />
                  <span>Start ({originBuilding.code})</span>
                </div>
              )}
              {nextCourse && nextDecoded?.isValid && (
                <div className="flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded-full bg-[#0284C7] inline-block" />
                  <span>Next Class ({nextDecoded.buildingCode})</span>
                </div>
              )}
            </div>

            {showWalkingRoute && (
              <div className="flex items-center gap-1.5 text-[#0F172A] font-semibold">
                <Route className="w-3.5 h-3.5" />
                <span>
                  {userMapPos ? 'Your GPS' : `Bldg ${originBuilding.code}`} → Bldg{' '}
                  {selectedBuilding.code}:{' '}
                  <span className="font-mono tabular-nums">{formatDistance(selectedWalkInfo.meters)}</span> (~
                  {formatMinutesToHours(selectedWalkInfo.minutes)})
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Right Details Column */}
        <div className="lg:col-span-4 space-y-4">
          {/* Selected Building Card */}
          <div className="p-5 rounded-2xl bg-white border border-[#E2E8F0] space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3 min-w-0">
                <div className="w-11 h-11 rounded-xl bg-[#0284C7] text-white flex items-center justify-center font-mono text-base font-extrabold shrink-0">
                  {selectedBuilding.code}
                </div>
                <div className="min-w-0">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#64748B]">
                    {selectedBuilding.category}
                  </span>
                  <h3 className="text-sm sm:text-base font-extrabold text-[#0F172A] leading-snug">
                    {selectedBuilding.nameEn}
                  </h3>
                </div>
              </div>
              <a
                href={selectedBuilding.mapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                title={`Open Bldg ${selectedBuilding.code} in Google Maps`}
                className="p-2 rounded-xl bg-[#F7F9FC] hover:bg-[#EEF3F9] border border-[#E2E8F0] text-[#0F172A] shrink-0"
              >
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>

            <p className="text-xs text-[#475569] leading-relaxed">{selectedBuilding.description}</p>

            {/* Walk Time & Real Distance */}
            <div className="grid grid-cols-2 gap-2.5 text-center">
              <div className="p-3 rounded-xl bg-[#F7F9FC] border border-[#E2E8F0]">
                <div className="text-[10px] text-[#64748B] font-semibold flex items-center justify-center gap-1">
                  <Footprints className="w-3 h-3 text-[#0F172A]" />
                  <span>Walk Time</span>
                </div>
                <div className="text-sm font-mono font-extrabold text-[#0F172A] mt-0.5 tabular-nums">
                  ~{formatMinutesToHours(selectedWalkInfo.minutes)}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-[#EEF3F9] border border-[#E2E8F0]">
                <div className="text-[10px] text-[#475569] font-semibold flex items-center justify-center gap-1">
                  <Navigation className="w-3 h-3 text-[#0F172A]" />
                  <span>{selectedWalkInfo.usedRealGps ? 'Real Distance' : 'Distance'}</span>
                </div>
                <div className="text-sm font-mono font-extrabold text-[#0F172A] mt-0.5 tabular-nums">
                  {formatDistance(selectedWalkInfo.meters)}
                </div>
              </div>
            </div>

            {/* Exact Coordinates Strip */}
            <div className="px-3 py-2 rounded-xl bg-[#F7F9FC] border border-[#E2E8F0] flex items-center justify-between text-[10px] font-mono text-[#64748B]">
              <span>
                {selectedBuilding.lat.toFixed(5)}°N, {selectedBuilding.lng.toFixed(5)}°E
              </span>
              <a
                href={selectedBuilding.mapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[#0F172A] hover:underline font-bold"
              >
                Maps Pin ↗
              </a>
            </div>

            {/* Key Facilities */}
            <div className="space-y-1.5">
              <div className="text-[11px] font-bold text-[#475569]">Key Facilities</div>
              <div className="flex flex-wrap gap-1.5">
                {selectedBuilding.facilities.map((fac) => (
                  <span
                    key={fac}
                    className="px-2.5 py-1 rounded-lg bg-[#F7F9FC] border border-[#E2E8F0] text-[11px] text-[#0F172A] font-medium"
                  >
                    {fac}
                  </span>
                ))}
              </div>
            </div>

            {/* Room Numbering Guide */}
            <div className="p-3 rounded-xl bg-[#F7F9FC] border border-[#E2E8F0] text-[11px] text-[#475569] space-y-1">
              <div className="font-bold text-[#0F172A] flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5" />
                <span>Room Numbering Rule</span>
              </div>
              <p className="leading-relaxed">
                {selectedBuilding.code === 'G/B'
                  ? 'Clinics rooms start with G/B followed by clinic or hall number.'
                  : `Prefix "${selectedBuilding.code}" identifies this building, next digit is floor (1, 2, 3 or B for basement), last two digits are the room.`}
              </p>
            </div>
          </div>

          {/* All 13 Buildings Reference Directory */}
          <div className="p-5 rounded-2xl bg-white border border-[#E2E8F0] space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#0F172A]">{t.campusMode.allBuildings}</h3>
              <span className="text-[11px] font-mono text-[#64748B]">
                {filteredBuildings.length}/{ASU_BUILDINGS.length}
              </span>
            </div>

            <input
              type="text"
              value={buildingSearch}
              onChange={(e) => setBuildingSearch(e.target.value)}
              placeholder="Search building or facility..."
              className="w-full h-10 px-3 rounded-xl bg-white border border-[#DCE4EF] text-xs text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#0284C7]"
            />

            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              {(['all', 'academic', 'admin', 'sports', 'health'] as CategoryFilter[]).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold capitalize whitespace-nowrap cursor-pointer ${
                    categoryFilter === cat
                      ? 'bg-[#0284C7] text-white'
                      : 'bg-[#F7F9FC] text-[#475569] border border-[#E2E8F0] hover:text-[#0F172A]'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            <div className="space-y-1.5 max-h-64 overflow-y-auto pe-1 text-xs">
              {filteredBuildings.length === 0 ? (
                <div className="text-center py-6 text-[#64748B] text-xs">
                  No matching ASU buildings found.
                </div>
              ) : (
                filteredBuildings.map((b) => (
                  <button
                    key={b.code}
                    type="button"
                    onClick={() => focusBuildingOnMap(b.code)}
                    className={`w-full p-2.5 rounded-xl border text-start flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                      selectedBuildingCode === b.code
                        ? 'bg-[#EEF3F9] border-[#0284C7] text-[#0F172A] font-semibold'
                        : 'bg-[#F7F9FC] border-[#E2E8F0] text-[#475569] hover:bg-[#EEF3F9]/75 hover:text-[#0F172A]'
                    }`}
                  >
                    <span className="leading-snug break-words">{b.nameEn}</span>
                    <span className="font-mono font-bold text-[#0F172A] bg-white border border-[#DCE4EF] px-2 py-0.5 rounded-md shrink-0">
                      {b.code}
                    </span>
                  </button>
                ))
              )}
            </div>
          </div>

          {/* Next Class Walking Summary */}
          {nextCourse && (
            <div className="p-4 rounded-2xl bg-[#EEF3F9] border border-[#E2E8F0] text-[#0F172A] text-xs flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-[#475569] font-medium text-[11px]">Next Lecture</div>
                <div className="font-semibold text-[#0F172A] leading-snug break-words mt-0.5">
                  {nextCourse.courseName} ({nextCourse.classroom})
                </div>
                <div className="text-[11px] text-[#475569] mt-0.5 font-mono tabular-nums">
                  {formatDistance(nextClassWalkInfo.meters)} away
                </div>
              </div>
              <button
                type="button"
                onClick={() => focusBuildingOnMap(targetBldCode)}
                className="font-mono font-semibold text-white bg-[#0284C7] hover:bg-[#0369A1] px-3 py-2 rounded-xl flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors"
              >
                <Clock className="w-3.5 h-3.5" />
                <span>~{formatMinutesToHours(nextClassWalkInfo.minutes)}</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Today's schedule quick preview */}
      <div className="p-5 rounded-2xl bg-white border border-[#E2E8F0] space-y-3.5">
        <h3 className="text-sm font-bold text-[#0F172A]">{t.campusMode.todaySchedule}</h3>
        {schedule.filter((s) => s.type === 'class').length === 0 ? (
          <div className="text-xs text-[#64748B] py-4 text-center">
            No enrolled lectures on your schedule yet. Add courses in My Courses to locate rooms on the map.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {schedule
              .filter((s) => s.type === 'class')
              .map((s) => {
                const dec = decodeAsuClassroom(s.location);
                return (
                  <div
                    key={s.scheduleId}
                    className="p-4 rounded-xl bg-[#F7F9FC] border border-[#E2E8F0] space-y-2 text-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-bold text-[#0F172A]">{s.title}</div>
                        <div className="text-[#475569] font-mono text-[11px] mt-0.5">
                          {formatTime12h(s.startTime)} - {formatTime12h(s.endTime)}
                        </div>
                      </div>
                      {dec.isValid && (
                        <button
                          type="button"
                          onClick={() => focusBuildingOnMap(dec.buildingCode)}
                          className="px-2.5 py-1 rounded-lg bg-[#0284C7] hover:bg-[#0369A1] text-white font-semibold text-[10px] shrink-0 cursor-pointer transition-colors"
                        >
                          Bldg {dec.buildingCode}
                        </button>
                      )}
                    </div>
                    <div className="text-[#475569] flex items-start gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-[#0F172A] shrink-0 mt-0.5" />
                      <span className="leading-snug break-words">
                        {s.location} · {dec.summaryEn}
                      </span>
                    </div>
                  </div>
                );
              })}
          </div>
        )}
      </div>
    </div>
  );
}
