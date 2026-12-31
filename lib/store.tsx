'use client';

import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import {
  Student,
  Administrator,
  AdminAccount,
  Course,
  ScheduleItem,
  CommunityEvent,
  Announcement,
  NotificationItem,
  CampusWeatherAlert,
  CampusIncident,
  IncidentStatus,
  CourseRecommendationGroup,
  NotificationPreferences,
} from '@/types/campusx';
import type { CounselorPublicProfile } from '@/lib/mental-health/types';
import {
  INITIAL_STUDENT,
  INITIAL_STUDENTS_DIRECTORY,
  INITIAL_ADMIN_ACCOUNTS,
  INITIAL_COURSES,
  INITIAL_SCHEDULE,
  INITIAL_EVENTS,
  INITIAL_ANNOUNCEMENTS,
  INITIAL_NOTIFICATIONS,
  INITIAL_CAMPUS_WEATHER,
  INITIAL_CAMPUS_INCIDENTS,
} from '@/lib/mock-data';
import { Language, translations } from '@/lib/translations';
import { getSupabaseClient, isSupabaseConfigured } from '@/lib/supabase';
import {
  ASU_BUILDINGS,
  decodeAsuClassroom,
  estimateWalkingMinutesToBuilding,
  findCourseTimeConflict,
  isInsideAsuCampus,
  parseTimeToMinutes,
} from '@/lib/asu-campus';

export type ActiveView =
  | 'dashboard'
  | 'campus-mode'
  | 'recommended-courses'
  | 'schedule'
  | 'courses'
  | 'community'
  | 'campus-vision'
  | 'mental-health'
  | 'settings'
  | 'profile';

const CACHE_KEY = 'campusx_offline_cache_v2';
const SESSION_KEY = 'campusx_student_session_v2';
const PREFS_KEY = 'campusx_notif_prefs_v2';

interface StoreContextType {
  activeView: ActiveView;
  setActiveView: (view: ActiveView) => void;
  language: Language;
  setLanguage: (lang: Language) => void;
  t: typeof translations.en;

  // Student Authentication & Onboarding
  isAuthReady: boolean;
  isAuthenticated: boolean;
  student: Student;
  registerStudent: (data: {
    fullName: string;
    universityId: string;
    email: string;
    phoneNumber: string;
    faculty: string;
    major: string;
    academicYear: number;
    password: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  loginStudent: (identifier: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  changeStudentPassword: (
    currentPassword: string,
    newPassword: string,
    confirmPassword: string
  ) => Promise<{ ok: boolean; error?: string; message?: string }>;
  requestPasswordReset: (params: {
    universityId: string;
    email: string;
    phoneNumber: string;
  }) => Promise<{ ok: boolean; resetToken?: string; error?: string; message?: string }>;
  logoutStudent: () => void;
  updateStudent: (data: Partial<Student>) => Promise<void>;
  completeOnboarding: (uploadedCourses: Course[]) => Promise<void>;

  // Separate Admin Portal Auth & Management (in-memory Bearer token RBAC)
  isAdminAuthenticated: boolean;
  currentAdmin: Administrator | null;
  loginAdmin: (username: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  logoutAdmin: () => void;
  studentsDirectory: Student[];
  adminUpdateStudent: (studentId: string, updates: Partial<Student>) => Promise<void>;
  adminDeleteStudent: (studentId: string) => Promise<void>;
  adminAccounts: AdminAccount[];
  createAdminAccount: (data: {
    username: string;
    password: string;
    fullName: string;
    department: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  deleteAdminAccount: (id: string) => Promise<void>;
  counselorAccounts: CounselorPublicProfile[];
  isLoadingCounselors: boolean;
  counselorsError: string | null;
  refreshCounselorAccounts: (tokenOverride?: string) => Promise<{ ok: boolean; error?: string }>;
  createCounselorAccountAdmin: (data: {
    email: string;
    password: string;
    fullName: string;
    displayTitle: string;
    specialization: string;
    role: 'counselor' | 'supervisor';
    officeLocation?: string;
  }) => Promise<{ ok: boolean; counselor?: CounselorPublicProfile; error?: string }>;
  updateCounselorAccountAdmin: (
    counselorId: string,
    updates: {
      email?: string;
      fullName?: string;
      displayTitle?: string;
      specialization?: string;
      role?: 'counselor' | 'supervisor';
      officeLocation?: string;
      isActive?: boolean;
      newPassword?: string;
    }
  ) => Promise<{ ok: boolean; error?: string }>;
  deleteCounselorAccountAdmin: (counselorId: string) => Promise<{ ok: boolean; error?: string }>;

  // Courses & Schedule (with auto-purge of expired quizzes/assignments)
  courses: Course[];
  addCourse: (course: Course) => Promise<{ ok: boolean; error?: string }>;
  addCoursesBatch: (
    newCourses: Course[]
  ) => Promise<{ addedCount: number; skippedCount: number; conflicts: string[] }>;
  updateCourse: (courseId: string, updatedCourse: Course) => Promise<{ ok: boolean; error?: string }>;
  deleteCourse: (courseId: string) => Promise<void>;
  schedule: ScheduleItem[];
  addScheduleItem: (item: ScheduleItem) => Promise<void>;
  deleteScheduleItem: (id: string) => Promise<void>;

  // AI Recommended External Courses
  courseRecommendations: CourseRecommendationGroup[];
  isLoadingRecommendations: boolean;
  refreshCourseRecommendations: (coursesOverride?: Course[]) => Promise<void>;

  // Community Hub (Simple Event Proposal -> Admin Publish -> Public List)
  events: CommunityEvent[];
  submitEventProposal: (event: Omit<CommunityEvent, 'eventId' | 'status'>) => Promise<void>;
  approveEvent: (eventId: string) => Promise<void>;
  rejectEvent: (eventId: string) => Promise<void>;
  deleteEvent: (eventId: string) => Promise<void>;

  // Announcements
  announcements: Announcement[];
  addAnnouncement: (announcement: Omit<Announcement, 'announcementId' | 'publishDate'>) => Promise<void>;
  deleteAnnouncement: (id: string) => Promise<void>;

  // Problem Reports
  campusIncidents: CampusIncident[];
  submitCampusIncident: (
    incident: Omit<CampusIncident, 'incidentId' | 'submittedAt' | 'status'>
  ) => Promise<string>;
  updateIncidentStatus: (incidentId: string, status: IncidentStatus) => Promise<void>;
  deleteCampusIncident: (incidentId: string) => Promise<void>;

  // Smart Campus GPS & Context
  userCoordinates: { lat: number; lng: number } | null;
  locationPermissionStatus: 'prompt' | 'granted' | 'denied' | 'unsupported';
  requestLocationAccess: () => Promise<void>;
  simulatedLocation: string;
  setSimulatedLocation: (loc: string) => void;
  walkingSpeed: 'normal' | 'brisk';
  setWalkingSpeed: (speed: 'normal' | 'brisk') => void;
  campusWeather: CampusWeatherAlert;
  refreshCampusWeather: () => Promise<void>;

  // Notifications & Real Push Preferences
  notifications: NotificationItem[];
  pushNotification: (input: {
    title: string;
    message: string;
    category?: NotificationItem['category'];
    targetView?: ActiveView;
    severity?: NotificationItem['severity'];
    playChime?: boolean;
    showBanner?: boolean;
    id?: string;
  }) => void;
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;
  clearNotifications: () => void;
  notificationPrefs: NotificationPreferences;
  updateNotificationPrefs: (prefs: Partial<NotificationPreferences>) => void;
  requestNotificationPermission: () => Promise<void>;

  // Real Offline State (Triggered automatically by network disconnect)
  isOffline: boolean;
  lastSyncTime: string;

  // UI Dialog States
  isNotificationDrawerOpen: boolean;
  setIsNotificationDrawerOpen: (open: boolean) => void;
  toastMessage: string | null;
  toastSeverity: 'info' | 'success' | 'warning' | 'error';
  showToast: (msg: string, severity?: 'info' | 'success' | 'warning' | 'error') => void;
  clearToast: () => void;
  supabaseConnected: boolean;
}

const StoreContext = createContext<StoreContextType | null>(null);

function isItemExpired(item: ScheduleItem): boolean {
  if (item.type === 'class') return false; // Weekly classes do not auto-expire
  if (item.dueDateTime) {
    const dueMs = new Date(item.dueDateTime).getTime();
    if (!Number.isNaN(dueMs) && dueMs < Date.now()) {
      return true;
    }
  } else if (item.date && item.endTime) {
    const combined = new Date(`${item.date}T${item.endTime}:00`).getTime();
    if (!Number.isNaN(combined) && combined < Date.now()) {
      return true;
    }
  }
  return false;
}

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [activeView, setActiveView] = useState<ActiveView>('dashboard');
  const [language, setLanguageState] = useState<Language>('en');
  const [isAuthReady, setIsAuthReady] = useState(false);

  // Student Auth (Bearer token held in React memory only)
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [studentAuthToken, setStudentAuthToken] = useState<string | null>(null);
  const [student, setStudent] = useState<Student>(INITIAL_STUDENT);
  const [studentsDirectory, setStudentsDirectory] = useState<Student[]>(INITIAL_STUDENTS_DIRECTORY);

  // Admin Auth (completely separate for /admin; Bearer token strictly in memory — never localStorage)
  const [isAdminAuthenticated, setIsAdminAuthenticated] = useState(false);
  const [adminAuthToken, setAdminAuthToken] = useState<string | null>(null);
  const [currentAdmin, setCurrentAdmin] = useState<Administrator | null>(null);
  const [adminAccounts, setAdminAccounts] = useState<AdminAccount[]>(INITIAL_ADMIN_ACCOUNTS);
  const [counselorAccounts, setCounselorAccounts] = useState<CounselorPublicProfile[]>([]);
  const [isLoadingCounselors, setIsLoadingCounselors] = useState(false);
  const [counselorsError, setCounselorsError] = useState<string | null>(null);

  // Academic Data (isolated per student; never leak demo courses to other accounts)
  const [courses, setCourses] = useState<Course[]>([]);
  const [schedule, setSchedule] = useState<ScheduleItem[]>([]);
  const [courseRecommendations, setCourseRecommendations] = useState<CourseRecommendationGroup[]>([]);
  const [isLoadingRecommendations, setIsLoadingRecommendations] = useState(false);

  // Campus Hub, Announcements, Reports
  const [events, setEvents] = useState<CommunityEvent[]>(INITIAL_EVENTS);
  const [announcements, setAnnouncements] = useState<Announcement[]>(INITIAL_ANNOUNCEMENTS);
  const [campusIncidents, setCampusIncidents] = useState<CampusIncident[]>(INITIAL_CAMPUS_INCIDENTS);

  // Location & Weather
  const [userCoordinates, setUserCoordinates] = useState<{ lat: number; lng: number } | null>(null);
  const [locationPermissionStatus, setLocationPermissionStatus] = useState<
    'prompt' | 'granted' | 'denied' | 'unsupported'
  >('prompt');
  const [simulatedLocation, setSimulatedLocation] = useState<string>('1');
  const [walkingSpeed, setWalkingSpeed] = useState<'normal' | 'brisk'>('normal');
  const [campusWeather, setCampusWeather] = useState<CampusWeatherAlert>(INITIAL_CAMPUS_WEATHER);

  // Notifications & Preferences (in-app alerts active by default across all pages)
  const [notifications, setNotifications] = useState<NotificationItem[]>(INITIAL_NOTIFICATIONS);
  const [notificationPrefs, setNotificationPrefs] = useState<NotificationPreferences>({
    walkingWarnings: true,
    examDeadlines: true,
    inAppAlertsEnabled: true,
    blockReason: 'none',
    permissionStatus: 'default',
  });
  const firedAlertsRef = useRef<Set<string>>(new Set());
  const lastFetchedCoursesKeyRef = useRef<string>('');
  const gpsWatchIdRef = useRef<number | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Network Status (Real browser online/offline detection)
  const [isOffline, setIsOffline] = useState<boolean>(false);
  const [lastSyncTime, setLastSyncTime] = useState<string>('Just now');

  // UI states
  const [isNotificationDrawerOpen, setIsNotificationDrawerOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [toastSeverity, setToastSeverity] = useState<'info' | 'success' | 'warning' | 'error'>(
    'success'
  );

  const supabaseConnected = isSupabaseConfigured();

  const clearToast = useCallback(() => {
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setToastMessage(null);
  }, []);

  const showToast = useCallback(
    (msg: string, severity: 'info' | 'success' | 'warning' | 'error' = 'success') => {
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current);
      }
      setToastSeverity(severity);
      setToastMessage(msg);
      toastTimerRef.current = setTimeout(() => {
        setToastMessage((prev) => (prev === msg ? null : prev));
      }, severity === 'warning' || severity === 'error' ? 5500 : 3800);
    },
    []
  );

  // Sync HTML dir with English LTR
  useEffect(() => {
    document.documentElement.dir = 'ltr';
    document.documentElement.lang = 'en';
  }, [language]);

  // Persist Offline & Per-Student Cache to localStorage whenever authenticated student's courses/schedule/recommendations change
  useEffect(() => {
    if (typeof window === 'undefined' || !isAuthenticated || !student.studentId) return;
    try {
      const cachePayload = {
        student,
        courses,
        schedule,
        updatedAt: new Date().toISOString(),
      };
      localStorage.setItem(CACHE_KEY, JSON.stringify(cachePayload));
      localStorage.setItem(
        `campusx_student_data_${student.studentId}`,
        JSON.stringify({
          courses,
          schedule,
          courseRecommendations,
          updatedAt: cachePayload.updatedAt,
        })
      );
    } catch {
      // ignore storage quota errors
    }
  }, [isAuthenticated, student, courses, schedule, courseRecommendations]);

  const refreshCampusWeather = useCallback(async () => {
    if (typeof window === 'undefined' || !navigator.onLine) return;
    try {
      const res = await fetch('/api/weather', { cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      if (data && typeof data.temperatureC === 'number') {
        setCampusWeather(data as CampusWeatherAlert);
      }
    } catch {
      // keep existing weather snapshot
    }
  }, []);

  const playAlertChime = useCallback(() => {
    if (typeof window === 'undefined') return;
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const now = ctx.currentTime;
      const notes = [587.33, 880]; // D5 -> A5 gentle chime
      notes.forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + i * 0.11);
        gain.gain.setValueAtTime(0.001, now + i * 0.11);
        gain.gain.exponentialRampToValueAtTime(0.07, now + i * 0.11 + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.11 + 0.25);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + i * 0.11);
        osc.stop(now + i * 0.11 + 0.26);
      });
    } catch {
      // Audio playback skipped cleanly
    }
  }, []);

  const dispatchBrowserNotification = useCallback(async (title: string, body: string) => {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    if (Notification.permission !== 'granted') return;

    const options: NotificationOptions = {
      body,
      icon: '/campusx-icon.png',
      badge: '/campusx-icon.png',
      tag: title,
    };

    try {
      if ('serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.getRegistration();
        if (reg && typeof reg.showNotification === 'function') {
          await reg.showNotification(title, options);
          return;
        }
      }
      new Notification(title, options);
    } catch {
      try {
        new Notification(title, options);
      } catch {
        // Fallback handled by in-app notification center & toast
      }
    }
  }, []);

  const pushNotification = useCallback<StoreContextType['pushNotification']>(
    (input) => {
      const nowLabel = new Date().toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
      });
      const item: NotificationItem = {
        id: input.id || `notif_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        title: input.title,
        message: input.message,
        dateSent: nowLabel,
        category: input.category || 'system',
        isRead: false,
        targetView: input.targetView,
        severity: input.severity || 'info',
      };

      setNotifications((prev) => [item, ...prev.filter((n) => n.id !== item.id)].slice(0, 60));

      if (input.showBanner !== false) {
        const toastType =
          input.severity === 'error'
            ? 'error'
            : input.severity === 'warning'
            ? 'warning'
            : input.severity === 'success'
            ? 'success'
            : 'info';
        showToast(`${input.title} — ${input.message}`, toastType);
      }
      if (input.playChime !== false) {
        playAlertChime();
      }
      void dispatchBrowserNotification(input.title, input.message);
    },
    [showToast, playAlertChime, dispatchBrowserNotification]
  );

  // Persist notifications per authenticated student across refreshes & routes
  useEffect(() => {
    if (typeof window === 'undefined' || !isAuthenticated || !student.studentId) return;
    try {
      localStorage.setItem(
        `campusx_notifications_v2_${student.studentId}`,
        JSON.stringify(notifications.slice(0, 60))
      );
    } catch {
      // ignore storage quota errors
    }
  }, [isAuthenticated, student.studentId, notifications]);

  // Real Online / Offline Listener + Weather Sync
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const initTimer = setTimeout(() => {
      setIsOffline(!navigator.onLine);
      void refreshCampusWeather();
    }, 0);

    const weatherInterval = setInterval(() => {
      void refreshCampusWeather();
    }, 10 * 60 * 1000);

    const handleOnline = () => {
      setIsOffline(false);
      setLastSyncTime(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
      showToast('Internet connection restored.');
      void refreshCampusWeather();
    };
    const handleOffline = () => {
      setIsOffline(true);
      showToast('Network disconnected — switched to cached Offline Mode.');
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      clearTimeout(initTimer);
      clearInterval(weatherInterval);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [showToast, refreshCampusWeather]);

  // Continuous GPS watch when permission is granted so inside-campus tracking stays live
  useEffect(() => {
    if (typeof window === 'undefined' || !('geolocation' in navigator)) return;
    if (locationPermissionStatus !== 'granted') {
      if (gpsWatchIdRef.current !== null) {
        navigator.geolocation.clearWatch(gpsWatchIdRef.current);
        gpsWatchIdRef.current = null;
      }
      return;
    }

    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        const coords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setUserCoordinates(coords);
        const check = isInsideAsuCampus(coords.lat, coords.lng);
        if (check.inside) {
          setSimulatedLocation(check.nearestBuilding.code);
        }
      },
      () => {},
      { enableHighAccuracy: true, maximumAge: 15000, timeout: 15000 }
    );
    gpsWatchIdRef.current = watchId;

    return () => {
      navigator.geolocation.clearWatch(watchId);
      if (gpsWatchIdRef.current === watchId) {
        gpsWatchIdRef.current = null;
      }
    };
  }, [locationPermissionStatus]);

  // Load initial session, cached data, SW registration, and Supabase data
  useEffect(() => {
    if (typeof window === 'undefined') return;

    // 1. Synchronous local bootstrap FIRST (zero awaits) so the UI NEVER stalls on "Loading CampusX..."
    try {
      // Load saved notification prefs (in-app alerts always active by default)
      try {
        const savedPrefs = localStorage.getItem(PREFS_KEY);
        const browserPerm: NotificationPreferences['permissionStatus'] =
          'Notification' in window
            ? (Notification.permission as NotificationPreferences['permissionStatus'])
            : 'unsupported';
        if (savedPrefs) {
          const parsed = JSON.parse(savedPrefs) as NotificationPreferences;
          setNotificationPrefs({
            ...parsed,
            permissionStatus: browserPerm,
            inAppAlertsEnabled: true,
            blockReason: browserPerm === 'granted' ? 'none' : parsed.blockReason || 'none',
          });
        } else {
          setNotificationPrefs((prev) => ({
            ...prev,
            permissionStatus: browserPerm,
            inAppAlertsEnabled: true,
          }));
        }
      } catch {
        // ignore
      }

      // Restore cached student session (always restore student's own courses on reload)
      try {
        const savedSession = localStorage.getItem(SESSION_KEY);
        if (savedSession) {
          const parsedStudent: Student = JSON.parse(savedSession);
          setStudent(parsedStudent);
          setIsAuthenticated(true);

          const perStudentRaw = localStorage.getItem(`campusx_student_data_${parsedStudent.studentId}`);
          if (perStudentRaw) {
            const perData = JSON.parse(perStudentRaw);
            const restoredCourses: Course[] = Array.isArray(perData.courses) ? perData.courses : [];
            setCourses(restoredCourses);
            if (Array.isArray(perData.schedule)) setSchedule(perData.schedule);
            if (Array.isArray(perData.courseRecommendations) && perData.courseRecommendations.length > 0) {
              setCourseRecommendations(perData.courseRecommendations);
              lastFetchedCoursesKeyRef.current = restoredCourses
                .map((c) => c.courseName.trim().toLowerCase())
                .sort()
                .join('|');
            }
          } else if (parsedStudent.studentId === INITIAL_STUDENT.studentId) {
            setCourses(INITIAL_COURSES);
            setSchedule(INITIAL_SCHEDULE);
          } else {
            const rawCache = localStorage.getItem(CACHE_KEY);
            if (rawCache) {
              const parsed = JSON.parse(rawCache);
              if (parsed.student?.studentId === parsedStudent.studentId) {
                if (Array.isArray(parsed.courses)) setCourses(parsed.courses);
                if (Array.isArray(parsed.schedule)) setSchedule(parsed.schedule);
              }
            }
          }

          const savedNotifsRaw = localStorage.getItem(
            `campusx_notifications_v2_${parsedStudent.studentId}`
          );
          if (savedNotifsRaw) {
            const parsedNotifs = JSON.parse(savedNotifsRaw);
            if (Array.isArray(parsedNotifs)) {
              const cleanedNotifs = (parsedNotifs as NotificationItem[]).filter(
                (n) =>
                  n &&
                  n.id !== 'notif_01' &&
                  n.id !== 'notif_02' &&
                  !String(n.id || '').startsWith('notif_test_')
              );
              setNotifications(cleanedNotifs);
            }
          }
        }

        // Restore any locally published events (used when Supabase is offline/unconfigured)
        const localEventsRaw = localStorage.getItem('campusx_events_live_v1');
        if (localEventsRaw) {
          const parsedEvents = JSON.parse(localEventsRaw);
          if (Array.isArray(parsedEvents) && parsedEvents.length > 0) {
            setEvents(parsedEvents as CommunityEvent[]);
          }
        }

        // Clean up any legacy client-side admin storage key — admin sessions require live server auth
        localStorage.removeItem('campusx_admin_session_v2');
      } catch {
        // ignore
      }
    } finally {
      // Unblock UI immediately and unconditionally — zero awaits before this line
      setIsAuthReady(true);
    }

    // 2. Non-blocking background tasks (never block initial page render)
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker
        .register('/sw.js', { updateViaCache: 'none' })
        .then((reg) => reg.update().catch(() => {}))
        .catch(() => {});
    }

    if ('permissions' in navigator && 'geolocation' in navigator) {
      navigator.permissions
        .query({ name: 'geolocation' })
        .then((perm) => {
          setLocationPermissionStatus(perm.state);
          if (perm.state === 'granted') {
            navigator.geolocation.getCurrentPosition(
              (pos) => {
                const coords = {
                  lat: pos.coords.latitude,
                  lng: pos.coords.longitude,
                };
                setUserCoordinates(coords);
                const check = isInsideAsuCampus(coords.lat, coords.lng);
                if (check.inside) {
                  setSimulatedLocation(check.nearestBuilding.code);
                }
              },
              () => {},
              { enableHighAccuracy: true, timeout: 12000, maximumAge: 15000 }
            );
          }
        })
        .catch(() => {});
    }

    // 3. Hydrate from Supabase in the background if configured & online
    async function hydrateFromSupabase() {
      const supabase = await getSupabaseClient();
      if (supabase && navigator.onLine) {
        try {
          const [studentsRes, adminsRes, eventsRes, reportsRes, announcementsRes] = await Promise.all([
            supabase.from('students').select('*'),
            supabase.from('admin_accounts').select('*'),
            supabase.from('community_events').select('*').order('created_at', { ascending: false }),
            supabase.from('problem_reports').select('*').order('created_at', { ascending: false }),
            supabase.from('announcements').select('*').order('created_at', { ascending: false }),
          ]);

          if (studentsRes.data && studentsRes.data.length > 0) {
            const mappedStudents: Student[] = studentsRes.data.map((row: Record<string, any>) => ({
              userId: row.id,
              studentId: row.id,
              universityId: row.university_id,
              fullName: row.full_name,
              email: row.email,
              phoneNumber: row.phone_number || '',
              role: 'student',
              faculty: row.faculty,
              major: row.major,
              academicYear: row.academic_year || 1,
              onboardingCompleted: row.onboarding_completed,
              status: row.status || 'active',
              passwordHash: row.password_hash,
              createdAt: row.created_at,
            }));
            setStudentsDirectory(mappedStudents);
          }

          if (adminsRes.data && adminsRes.data.length > 0) {
            const mappedAdmins: AdminAccount[] = adminsRes.data.map((row: Record<string, any>) => ({
              id: row.id,
              username: row.username,
              passwordHash: row.password_hash,
              fullName: row.full_name,
              department: row.department,
              createdAt: row.created_at,
            }));
            setAdminAccounts(mappedAdmins);
          }

          if (eventsRes.data && eventsRes.data.length > 0) {
            setEvents(
              eventsRes.data.map((row: Record<string, any>) => ({
                eventId: row.id,
                title: row.title,
                description: row.description,
                eventDate: row.event_date,
                startTime: row.start_time,
                endTime: row.end_time,
                location: row.location,
                organizer: row.organizer,
                contactInfo: row.contact_info,
                category: row.category,
                status: row.status,
                submittedByStudentId: row.submitted_by,
              }))
            );
          }

          if (reportsRes.data) {
            setCampusIncidents(
              reportsRes.data.map((row: Record<string, any>) => ({
                incidentId: row.id,
                studentId: row.student_id,
                studentName: row.student_name,
                isConfidential: Boolean(row.is_confidential),
                title: row.title,
                description: row.description,
                category: row.category,
                priority: row.priority,
                status: row.status,
                building: row.building,
                floor: row.floor,
                room: row.room,
                imageUrl: row.image_url,
                submittedAt: row.created_at,
                assignedDepartment: row.assigned_department,
              }))
            );
          }

          if (announcementsRes.data && announcementsRes.data.length > 0) {
            setAnnouncements(
              announcementsRes.data.map((row: Record<string, any>) => ({
                announcementId: row.id,
                title: row.title,
                content: row.content,
                category: row.category,
                publishDate: row.publish_date,
                author: row.author,
              }))
            );
          }
        } catch (err) {
          console.warn('Supabase bootstrap fallback active:', err);
        }
      }
    }

    void hydrateFromSupabase();
  }, []);

  // Hydrate student's courses & tasks when authenticated
  useEffect(() => {
    async function loadStudentData() {
      if (!isAuthenticated || !student.studentId) return;
      const supabase = await getSupabaseClient();
      if (supabase && navigator.onLine) {
        try {
          const [crsRes, tskRes] = await Promise.all([
            supabase.from('student_courses').select('*').eq('student_id', student.studentId),
            supabase.from('student_tasks').select('*').eq('student_id', student.studentId),
          ]);

          if (crsRes.data && crsRes.data.length > 0) {
            const loadedCourses: Course[] = crsRes.data.map((r: Record<string, any>) => ({
              courseId: r.id,
              courseCode: r.course_code || '',
              courseName: r.course_name,
              creditHours: r.credit_hours || 3,
              instructorName: r.instructor_name || '',
              instructorEmail: '',
              classroom: r.classroom,
              building: r.building,
              days: Array.isArray(r.days) ? r.days : ['Sun', 'Tue', 'Thu'],
              startTime: r.start_time,
              endTime: r.end_time,
              color: '#35C8FF',
              syllabus: r.syllabus || '',
            }));
            setCourses(loadedCourses);

            // Rebuild lecture schedule items + keep non-expired tasks
            const lectureItems: ScheduleItem[] = loadedCourses.map((c) => ({
              scheduleId: `lec_${c.courseId}`,
              courseId: c.courseId,
              courseCode: c.courseCode,
              title: `${c.courseName}`,
              dayOfWeek: c.days.join('/'),
              startTime: c.startTime,
              endTime: c.endTime,
              location: c.classroom,
              building: c.building,
              type: 'class',
              status: 'upcoming',
            }));

            const loadedTasks: ScheduleItem[] = (tskRes.data || [])
              .map((tRow: Record<string, any>) => ({
                scheduleId: tRow.id,
                courseId: tRow.course_id || '',
                courseCode: tRow.course_code || '',
                title: tRow.title,
                date: tRow.due_date,
                dueDateTime: tRow.due_datetime,
                startTime: tRow.start_time || '12:00',
                endTime: tRow.end_time || '13:00',
                location: tRow.location || 'ASU',
                building: tRow.building || '',
                type: tRow.task_type || 'quiz',
                description: tRow.description || '',
                status: 'upcoming' as const,
              }))
              .filter((item) => !isItemExpired(item));

            setSchedule([...lectureItems, ...loadedTasks]);
          }
        } catch {
          // fallback to current state
        }
      }
    }
    loadStudentData();
  }, [isAuthenticated, student.studentId]);

  // Auto-Purge Expired Quizzes / Assignments / Exams & Fire Real Push Notifications
  useEffect(() => {
    const checkSchedulesAndAlerts = () => {
      // 1. Auto-purge past-due quizzes, assignments, exams
      setSchedule((prev) => {
        const expired = prev.filter((item) => isItemExpired(item));
        if (expired.length === 0) return prev;

        // Also delete expired items from Supabase if connected
        if (isSupabaseConfigured() && navigator.onLine) {
          void getSupabaseClient().then((supabase) => {
            if (!supabase) return;
            expired.forEach((exp) => {
              supabase.from('student_tasks').delete().eq('id', exp.scheduleId).then(() => {});
            });
          });
        }
        return prev.filter((item) => !isItemExpired(item));
      });

      if (!isAuthenticated) return;

      const sendPush = (key: string, title: string, body: string, category: NotificationItem['category']) => {
        if (firedAlertsRef.current.has(key)) return;
        firedAlertsRef.current.add(key);

        const newNotif: NotificationItem = {
          id: `notif_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          title,
          message: body,
          dateSent: 'Just now',
          category,
          isRead: false,
        };
        setNotifications((prev) => [newNotif, ...prev]);

        if (notificationPrefs.inAppAlertsEnabled || notificationPrefs.permissionStatus === 'granted') {
          showToast(`${title} — ${body}`);
          playAlertChime();
        }
        void dispatchBrowserNotification(title, body);
      };

      const now = new Date();
      const currentMinutesOfDay = now.getHours() * 60 + now.getMinutes();

      // 2. Campus Mode Walking Time Warning: 15 minutes before lecture with ON TIME / TIGHT / LATE status
      if (notificationPrefs.walkingWarnings && courses.length > 0) {
        const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
        const todayCode = dayNames[now.getDay()];

        courses.forEach((course) => {
          const cDays = Array.isArray(course.days) ? course.days : [];
          if (cDays.length > 0 && !cDays.includes(todayCode)) return;
          const lectureMinutes = parseTimeToMinutes(course.startTime);
          if (lectureMinutes < 0) return;
          const diffMins = lectureMinutes - currentMinutesOfDay;

          if (diffMins > 0 && diffMins <= 15) {
            const decoded = decodeAsuClassroom(course.classroom);
            const targetBld = decoded.isValid ? decoded.buildingCode : '1';
            const walkInfo = estimateWalkingMinutesToBuilding(
              userCoordinates,
              simulatedLocation,
              targetBld,
              walkingSpeed
            );
            const statusText =
              diffMins < walkInfo.minutes
                ? 'LATE'
                : diffMins <= walkInfo.minutes + 3
                ? 'TIGHT'
                : 'ON TIME';
            sendPush(
              `walk_${course.courseId}_${now.toDateString()}`,
              `Next Class: ${course.courseCode || course.courseName} in ${diffMins} mins`,
              `Room ${course.classroom} (${decoded.buildingNameEn}). Walk ~${walkInfo.minutes}m — Status: ${statusText}`,
              'campus'
            );
          }
        });
      }

      // 3. Exam, Quiz & Assignment Deadlines: 48 hours and 2 hours prior
      if (notificationPrefs.examDeadlines) {
        schedule
          .filter((item) => item.type !== 'class' && item.dueDateTime)
          .forEach((item) => {
            const dueMs = new Date(item.dueDateTime!).getTime();
            const hoursLeft = (dueMs - Date.now()) / (1000 * 60 * 60);
            if (hoursLeft > 0 && hoursLeft <= 2) {
              sendPush(
                `due_2h_${item.scheduleId}`,
                `2-Hour Reminder: ${item.title}`,
                `Less than 2 hours remaining for ${item.title} (${item.location}).`,
                'academic'
              );
            } else if (hoursLeft > 2 && hoursLeft <= 48) {
              sendPush(
                `due_48h_${item.scheduleId}`,
                `48-Hour Reminder: ${item.title}`,
                `${item.title} is scheduled within 48 hours.`,
                'academic'
              );
            }
          });
      }
    };

    checkSchedulesAndAlerts();
    const timer = setInterval(checkSchedulesAndAlerts, 30000);
    return () => clearInterval(timer);
  }, [
    isAuthenticated,
    courses,
    schedule,
    notificationPrefs.walkingWarnings,
    notificationPrefs.examDeadlines,
    notificationPrefs.inAppAlertsEnabled,
    notificationPrefs.permissionStatus,
    userCoordinates,
    simulatedLocation,
    walkingSpeed,
    language,
    showToast,
    playAlertChime,
    dispatchBrowserNotification,
  ]);

  // AI External Course Recommendations fetcher (strictly bound to student's enrolled courses)
  const refreshCourseRecommendations = useCallback(
    async (coursesOverride?: Course[]) => {
      const targetCourses = coursesOverride || courses;
      if (!targetCourses || targetCourses.length === 0) {
        lastFetchedCoursesKeyRef.current = '';
        setCourseRecommendations([]);
        return;
      }

      const coursesKey = targetCourses
        .map((c) => c.courseName.trim().toLowerCase())
        .sort()
        .join('|');
      lastFetchedCoursesKeyRef.current = coursesKey;

      setIsLoadingRecommendations(true);
      try {
        const res = await fetch('/api/courses/recommend', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            courses: targetCourses.map((c) => ({
              courseCode: c.courseCode,
              courseName: c.courseName,
              syllabus: c.syllabus,
            })),
          }),
        });
        const data = await res.json();
        if (Array.isArray(data?.recommendations)) {
          const allowedNames = new Set(
            targetCourses.map((c) => c.courseName.trim().toLowerCase())
          );
          setCourseRecommendations(
            data.recommendations.filter((g: CourseRecommendationGroup) =>
              allowedNames.has((g.courseName || '').trim().toLowerCase())
            )
          );
        }
      } catch (err) {
        console.warn('Recommendation fetch failed:', err);
      } finally {
        setIsLoadingRecommendations(false);
      }
    },
    [courses]
  );

  // Auto-generate recommendations once per unique course list (never infinite-loop on API errors)
  useEffect(() => {
    if (
      !isAuthenticated ||
      !student.onboardingCompleted ||
      courses.length === 0 ||
      isLoadingRecommendations ||
      isOffline
    ) {
      return;
    }

    const coursesKey = courses
      .map((c) => c.courseName.trim().toLowerCase())
      .sort()
      .join('|');

    if (lastFetchedCoursesKeyRef.current === coursesKey) {
      return;
    }

    const timer = setTimeout(() => {
      void refreshCourseRecommendations(courses);
    }, 0);
    return () => clearTimeout(timer);
  }, [
    isAuthenticated,
    student.onboardingCompleted,
    courses,
    isLoadingRecommendations,
    isOffline,
    refreshCourseRecommendations,
  ]);

  const setLanguage = (lang: Language) => {
    setLanguageState(lang);
  };

  // --- STUDENT AUTHENTICATION (Server-Verified APIs) ---
  const registerStudent: StoreContextType['registerStudent'] = async (data) => {
    try {
      const res = await fetch('/api/auth/student/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
      const payload = await res.json();
      if (!res.ok || !payload.student) {
        return { ok: false, error: payload.error || 'Registration failed.' };
      }

      const newStudent: Student = payload.student;
      setStudentsDirectory((prev) => [newStudent, ...prev]);
      setStudent(newStudent);
      setStudentAuthToken(payload.token || null);
      setCourses([]);
      setSchedule([]);
      setCourseRecommendations([]);
      setIsAuthenticated(true);
      localStorage.setItem(SESSION_KEY, JSON.stringify(newStudent));
      showToast('Account created! Upload your semester schedule to continue.');
      return { ok: true };
    } catch {
      return { ok: false, error: 'Unable to reach authentication server. Please try again.' };
    }
  };

  const restoreStudentCoursesFromCache = (targetStudentId: string) => {
    try {
      const perRaw = localStorage.getItem(`campusx_student_data_${targetStudentId}`);
      if (perRaw) {
        const parsed = JSON.parse(perRaw);
        const restoredCourses: Course[] = Array.isArray(parsed.courses) ? parsed.courses : [];
        setCourses(restoredCourses);
        setSchedule(Array.isArray(parsed.schedule) ? parsed.schedule : []);
        if (Array.isArray(parsed.courseRecommendations) && parsed.courseRecommendations.length > 0) {
          setCourseRecommendations(parsed.courseRecommendations);
          lastFetchedCoursesKeyRef.current = restoredCourses
            .map((c) => c.courseName.trim().toLowerCase())
            .sort()
            .join('|');
        } else {
          setCourseRecommendations([]);
          lastFetchedCoursesKeyRef.current = '';
        }
        return;
      }
    } catch {
      // ignore
    }
    setCourseRecommendations([]);
    lastFetchedCoursesKeyRef.current = '';
    if (targetStudentId === INITIAL_STUDENT.studentId) {
      setCourses(INITIAL_COURSES);
      setSchedule(INITIAL_SCHEDULE);
    } else {
      setCourses([]);
      setSchedule([]);
    }
  };

  const loginStudent: StoreContextType['loginStudent'] = async (identifier, password) => {
    try {
      const res = await fetch('/api/auth/student/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier, password }),
      });
      const payload = await res.json();
      if (!res.ok || !payload.student) {
        return { ok: false, error: payload.error || 'Invalid University ID, email, or password.' };
      }

      const logged: Student = payload.student;
      restoreStudentCoursesFromCache(logged.studentId);
      setStudent(logged);
      setStudentAuthToken(payload.token || null);
      setIsAuthenticated(true);
      localStorage.setItem(SESSION_KEY, JSON.stringify(logged));
      showToast(`Welcome back, ${logged.fullName}`);
      return { ok: true };
    } catch {
      return { ok: false, error: 'Unable to connect to sign-in service. Please try again.' };
    }
  };

  const changeStudentPassword: StoreContextType['changeStudentPassword'] = async (
    currentPassword,
    newPassword,
    confirmPassword
  ) => {
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (studentAuthToken) {
        headers.Authorization = `Bearer ${studentAuthToken}`;
      }
      const res = await fetch('/api/auth/student/change-password', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          currentPassword,
          newPassword,
          confirmPassword,
          identifier: student.email || student.universityId,
        }),
      });
      const payload = await res.json();
      if (!res.ok) {
        return { ok: false, error: payload.error || 'Could not update password.' };
      }
      pushNotification({
        title: 'Password Updated',
        message: 'Your CampusX student password was updated securely.',
        category: 'system',
        targetView: 'settings',
        severity: 'success',
        playChime: false,
      });
      return { ok: true, message: payload.message || 'Your password has been updated.' };
    } catch {
      return { ok: false, error: 'Network error while updating password.' };
    }
  };

  const requestPasswordReset: StoreContextType['requestPasswordReset'] = async (params) => {
    try {
      const res = await fetch('/api/auth/student/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(params),
      });
      const payload = await res.json();
      if (!res.ok) {
        return {
          ok: false,
          error: payload.error || 'Could not verify your account details.',
        };
      }
      return {
        ok: true,
        resetToken: payload.resetToken,
        message: payload.message,
      };
    } catch {
      return { ok: false, error: 'Unable to connect to password reset service.' };
    }
  };

  const logoutStudent = () => {
    lastFetchedCoursesKeyRef.current = '';
    setIsAuthenticated(false);
    setStudentAuthToken(null);
    setCourses([]);
    setSchedule([]);
    setCourseRecommendations([]);
    localStorage.removeItem(SESSION_KEY);
    setActiveView('dashboard');
    showToast('Signed out.');
  };

  const updateStudent = async (data: Partial<Student>) => {
    const updated = { ...student, ...data };
    setStudent(updated);
    localStorage.setItem(SESSION_KEY, JSON.stringify(updated));
    setStudentsDirectory((prev) => prev.map((s) => (s.studentId === updated.studentId ? updated : s)));

    const supabase = await getSupabaseClient();
    if (supabase && navigator.onLine) {
      await supabase
        .from('students')
        .update({
          full_name: updated.fullName,
          phone_number: updated.phoneNumber,
          faculty: updated.faculty,
          major: updated.major,
          academic_year: updated.academicYear,
        })
        .eq('id', updated.studentId);
    }
    pushNotification({
      title: 'Profile Updated',
      message: 'Your academic profile details have been saved.',
      category: 'system',
      targetView: 'profile',
      severity: 'success',
      playChime: false,
    });
  };

  const completeOnboarding = async (uploadedCourses: Course[]) => {
    const updatedStudent = { ...student, onboardingCompleted: true };
    setStudent(updatedStudent);
    localStorage.setItem(SESSION_KEY, JSON.stringify(updatedStudent));
    setCourses(uploadedCourses);

    const lectureItems: ScheduleItem[] = uploadedCourses.map((c) => ({
      scheduleId: `lec_${c.courseId}`,
      courseId: c.courseId,
      courseCode: c.courseCode,
      title: c.courseName,
      dayOfWeek: c.days.join('/'),
      startTime: c.startTime,
      endTime: c.endTime,
      location: c.classroom,
      building: c.building,
      type: 'class',
      status: 'upcoming',
    }));
    setSchedule(lectureItems);

    const supabase = await getSupabaseClient();
    if (supabase && navigator.onLine) {
      await supabase
        .from('students')
        .update({ onboarding_completed: true })
        .eq('id', student.studentId);

      if (uploadedCourses.length > 0) {
        await supabase.from('student_courses').delete().eq('student_id', student.studentId);
        await supabase.from('student_courses').insert(
          uploadedCourses.map((c) => ({
            id: c.courseId,
            student_id: student.studentId,
            course_code: c.courseCode,
            course_name: c.courseName,
            credit_hours: c.creditHours,
            instructor_name: c.instructorName,
            classroom: c.classroom,
            building: c.building,
            days: c.days,
            start_time: c.startTime,
            end_time: c.endTime,
            syllabus: c.syllabus || '',
          }))
        );
      }
    }

    setActiveView('dashboard');
    pushNotification({
      title: 'Schedule Activated',
      message: `Saved ${uploadedCourses.length} courses. Lecture & walking reminders are now active.`,
      category: 'academic',
      targetView: 'courses',
      severity: 'success',
    });
    void refreshCourseRecommendations(uploadedCourses);
  };

  // --- SEPARATE ADMIN AUTHENTICATION & SERVER-SIDE RBAC MANAGEMENT ---
  const callProtectedAdminApi = async (body: Record<string, unknown>) => {
    if (!adminAuthToken) {
      showToast('Administrator session expired. Please sign in again.');
      setIsAdminAuthenticated(false);
      setCurrentAdmin(null);
      return { ok: false, error: 'Unauthorized administrator session.' };
    }
    try {
      const res = await fetch('/api/admin/manage', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminAuthToken}`,
        },
        body: JSON.stringify(body),
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 401 || res.status === 403) {
        showToast('Administrator session expired. Please sign in again.');
        setIsAdminAuthenticated(false);
        setAdminAuthToken(null);
        setCurrentAdmin(null);
        return { ok: false, error: data.error || 'Administrator authorization required.' };
      }
      return { ok: res.ok, ...data };
    } catch {
      return { ok: false, error: 'Unable to reach administration server.' };
    }
  };

  const refreshCounselorAccounts = useCallback(
    async (tokenOverride?: string): Promise<{ ok: boolean; error?: string }> => {
      const tokenToUse = tokenOverride || adminAuthToken;
      if (!tokenToUse) {
        return { ok: false, error: 'Administrator session required.' };
      }
      setIsLoadingCounselors(true);
      setCounselorsError(null);
      try {
        const res = await fetch('/api/admin/manage', {
          headers: { Authorization: `Bearer ${tokenToUse}` },
          cache: 'no-store',
        });
        const data = await res.json().catch(() => ({}));
        if (res.status === 401 || res.status === 403) {
          setIsAdminAuthenticated(false);
          setAdminAuthToken(null);
          setCurrentAdmin(null);
          const msg = data.error || 'Administrator session expired. Please sign in again.';
          setCounselorsError(msg);
          return { ok: false, error: msg };
        }
        if (!res.ok) {
          const msg = data.error || 'Could not load counselor accounts from database.';
          setCounselorsError(msg);
          return { ok: false, error: msg };
        }
        if (Array.isArray(data.admins)) {
          setAdminAccounts(
            data.admins.map((a: Record<string, unknown>) => ({
              id: String(a.id),
              username: String(a.username),
              passwordHash: '',
              fullName: String(a.fullName || a.username),
              department: String(a.department || 'Administration'),
              createdAt: String(a.createdAt || ''),
            }))
          );
        }
        if (Array.isArray(data.counselors)) {
          setCounselorAccounts(data.counselors as CounselorPublicProfile[]);
        }
        return { ok: true };
      } catch {
        const msg = 'Unable to reach server to load counselor accounts.';
        setCounselorsError(msg);
        return { ok: false, error: msg };
      } finally {
        setIsLoadingCounselors(false);
      }
    },
    [adminAuthToken]
  );

  const loginAdmin: StoreContextType['loginAdmin'] = async (username, password) => {
    try {
      const res = await fetch('/api/admin/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.token || !data.admin) {
        return { ok: false, error: data.error || 'Invalid administrator credentials.' };
      }

      setAdminAuthToken(data.token);
      setCurrentAdmin(data.admin as Administrator);
      setIsAdminAuthenticated(true);

      // Hydrate latest admin & counselor lists through RBAC-protected endpoint
      await refreshCounselorAccounts(data.token);

      return { ok: true };
    } catch {
      return { ok: false, error: 'Unable to connect to administrator authentication service.' };
    }
  };

  const logoutAdmin = () => {
    setIsAdminAuthenticated(false);
    setAdminAuthToken(null);
    setCurrentAdmin(null);
    setCounselorAccounts([]);
    setCounselorsError(null);
  };

  const adminUpdateStudent = async (studentId: string, updates: Partial<Student>) => {
    const res = await callProtectedAdminApi({
      action: 'update_student',
      studentId,
      updates,
    });
    if (!res.ok) {
      showToast(res.error || 'Failed to update student record.');
      return;
    }

    setStudentsDirectory((prev) =>
      prev.map((s) => (s.studentId === studentId ? { ...s, ...updates } : s))
    );
    if (student.studentId === studentId) {
      const next = { ...student, ...updates };
      setStudent(next);
      localStorage.setItem(SESSION_KEY, JSON.stringify(next));
    }
    showToast('Student record updated successfully.');
  };

  const adminDeleteStudent = async (studentId: string) => {
    const res = await callProtectedAdminApi({
      action: 'delete_student',
      studentId,
    });
    if (!res.ok) {
      showToast(res.error || 'Failed to delete student record.');
      return;
    }
    setStudentsDirectory((prev) => prev.filter((s) => s.studentId !== studentId));
    showToast('Student account permanently deleted.');
  };

  const createAdminAccount: StoreContextType['createAdminAccount'] = async (data) => {
    const res = await callProtectedAdminApi({
      action: 'create_admin',
      username: data.username,
      password: data.password,
      fullName: data.fullName,
      department: data.department,
    });
    if (!res.ok) {
      return { ok: false, error: res.error || 'Could not create admin account.' };
    }

    if (res.admin) {
      const created: AdminAccount = {
        id: res.admin.id,
        username: res.admin.username,
        passwordHash: '',
        fullName: res.admin.fullName,
        department: res.admin.department,
        createdAt: res.admin.createdAt,
      };
      setAdminAccounts((prev) => [...prev, created]);
    }
    showToast(`New admin created: @${data.username.trim()}`);
    return { ok: true };
  };

  const deleteAdminAccount = async (id: string) => {
    const res = await callProtectedAdminApi({
      action: 'delete_admin',
      adminId: id,
    });
    if (!res.ok) {
      showToast(res.error || 'Could not remove admin account.');
      return;
    }
    setAdminAccounts((prev) => prev.filter((a) => a.id !== id));
    showToast('Admin account removed.');
  };

  const createCounselorAccountAdmin: StoreContextType['createCounselorAccountAdmin'] = async (
    data
  ) => {
    const res = await callProtectedAdminApi({
      action: 'create_counselor',
      email: data.email,
      password: data.password,
      fullName: data.fullName,
      displayTitle: data.displayTitle,
      specialization: data.specialization,
      role: data.role,
      officeLocation: data.officeLocation,
    });
    if (!res.ok) {
      return { ok: false, error: res.error || 'Could not create counselor account.' };
    }
    const createdCounselor = res.counselor as CounselorPublicProfile | undefined;
    if (createdCounselor) {
      setCounselorAccounts((prev) => [
        createdCounselor,
        ...prev.filter((c) => c.id !== createdCounselor.id),
      ]);
    }
    // Re-sync directly from database so the directory always reflects persisted rows
    await refreshCounselorAccounts();
    showToast(`Counselor account saved to database: ${data.fullName.trim()}`);
    return { ok: true, counselor: createdCounselor };
  };

  const updateCounselorAccountAdmin: StoreContextType['updateCounselorAccountAdmin'] = async (
    counselorId,
    updates
  ) => {
    const res = await callProtectedAdminApi({
      action: 'update_counselor',
      counselorId,
      updates,
    });
    if (!res.ok) {
      return { ok: false, error: res.error || 'Could not update counselor account.' };
    }
    if (res.counselor) {
      const updated = res.counselor as CounselorPublicProfile;
      setCounselorAccounts((prev) => prev.map((c) => (c.id === counselorId ? updated : c)));
    }
    await refreshCounselorAccounts();
    showToast(
      updates.newPassword
        ? 'Counselor account and password updated.'
        : 'Counselor account updated successfully.'
    );
    return { ok: true };
  };

  const deleteCounselorAccountAdmin: StoreContextType['deleteCounselorAccountAdmin'] = async (
    counselorId
  ) => {
    const res = await callProtectedAdminApi({
      action: 'delete_counselor',
      counselorId,
    });
    if (!res.ok) {
      showToast(res.error || 'Could not delete counselor account.');
      return { ok: false, error: res.error || 'Could not delete counselor account.' };
    }
    setCounselorAccounts((prev) => prev.filter((c) => c.id !== counselorId));
    showToast('Counselor account deleted.');
    return { ok: true };
  };

  // --- COURSES & SCHEDULE ---
  const addCourse: StoreContextType['addCourse'] = async (course) => {
    const startMins = parseTimeToMinutes(course.startTime);
    const endMins = parseTimeToMinutes(course.endTime);
    if (startMins < 0 || endMins < 0 || endMins <= startMins) {
      const msg = 'End time must be after start time.';
      showToast(msg);
      return { ok: false, error: msg };
    }

    const conflict = findCourseTimeConflict(course, courses);
    if (conflict) {
      const msg = `Time conflict with "${conflict.conflictingCourse}" on ${conflict.overlappingDays.join(', ')} (${conflict.timeRange}).`;
      showToast(msg);
      return { ok: false, error: msg };
    }

    const nextCourses = [course, ...courses];
    setCourses(nextCourses);

    const newScheduleItem: ScheduleItem = {
      scheduleId: `lec_${course.courseId}`,
      courseId: course.courseId,
      courseCode: course.courseCode,
      title: course.courseName,
      dayOfWeek: course.days.join('/'),
      startTime: course.startTime,
      endTime: course.endTime,
      location: course.classroom,
      building: course.building,
      type: 'class',
      status: 'upcoming',
    };
    setSchedule((prev) => [newScheduleItem, ...prev]);

    const supabase = await getSupabaseClient();
    if (supabase && navigator.onLine && isAuthenticated) {
      await supabase.from('student_courses').insert({
        id: course.courseId,
        student_id: student.studentId,
        course_code: course.courseCode,
        course_name: course.courseName,
        credit_hours: course.creditHours,
        instructor_name: course.instructorName,
        classroom: course.classroom,
        building: course.building,
        days: course.days,
        start_time: course.startTime,
        end_time: course.endTime,
        syllabus: course.syllabus || '',
      });
    }

    pushNotification({
      title: 'Course Added',
      message: `${course.courseName} (${course.classroom}) added to your weekly schedule.`,
      category: 'academic',
      targetView: 'courses',
      severity: 'success',
      playChime: false,
    });
    void refreshCourseRecommendations(nextCourses);
    return { ok: true };
  };

  const addCoursesBatch: StoreContextType['addCoursesBatch'] = async (incomingCourses) => {
    const workingCourses = [...courses];
    const added: Course[] = [];
    const conflicts: string[] = [];

    for (const course of incomingCourses) {
      const startMins = parseTimeToMinutes(course.startTime);
      const endMins = parseTimeToMinutes(course.endTime);
      if (startMins < 0 || endMins < 0 || endMins <= startMins) {
        conflicts.push(`${course.courseName}: invalid time range`);
        continue;
      }

      const duplicate = workingCourses.find(
        (existing) =>
          existing.courseName.trim().toLowerCase() === course.courseName.trim().toLowerCase() &&
          existing.startTime === course.startTime &&
          existing.endTime === course.endTime
      );
      if (duplicate) {
        conflicts.push(`${course.courseName}: already in your schedule`);
        continue;
      }

      const conflict = findCourseTimeConflict(course, workingCourses);
      if (conflict) {
        conflicts.push(
          `${course.courseName}: overlaps with ${conflict.conflictingCourse} (${conflict.overlappingDays.join(', ')})`
        );
        continue;
      }

      workingCourses.unshift(course);
      added.push(course);
    }

    if (added.length > 0) {
      setCourses(workingCourses);
      const newScheduleItems: ScheduleItem[] = added.map((c) => ({
        scheduleId: `lec_${c.courseId}`,
        courseId: c.courseId,
        courseCode: c.courseCode,
        title: c.courseName,
        dayOfWeek: c.days.join('/'),
        startTime: c.startTime,
        endTime: c.endTime,
        location: c.classroom,
        building: c.building,
        type: 'class',
        status: 'upcoming',
      }));
      setSchedule((prev) => [...newScheduleItems, ...prev]);

      const supabase = await getSupabaseClient();
      if (supabase && navigator.onLine && isAuthenticated) {
        await supabase.from('student_courses').insert(
          added.map((c) => ({
            id: c.courseId,
            student_id: student.studentId,
            course_code: c.courseCode,
            course_name: c.courseName,
            credit_hours: c.creditHours,
            instructor_name: c.instructorName,
            classroom: c.classroom,
            building: c.building,
            days: c.days,
            start_time: c.startTime,
            end_time: c.endTime,
            syllabus: c.syllabus || '',
          }))
        );
      }

      pushNotification({
        title: `${added.length} Courses Imported Automatically`,
        message:
          conflicts.length > 0
            ? `Added ${added.length} courses from your schedule photo (${conflicts.length} skipped due to conflicts/duplicates).`
            : `All ${added.length} courses were extracted and added to your ASU schedule.`,
        category: 'academic',
        targetView: 'courses',
        severity: 'success',
      });
      void refreshCourseRecommendations(workingCourses);
    }

    return {
      addedCount: added.length,
      skippedCount: conflicts.length,
      conflicts,
    };
  };

  const updateCourse: StoreContextType['updateCourse'] = async (courseId, updatedCourse) => {
    const startMins = parseTimeToMinutes(updatedCourse.startTime);
    const endMins = parseTimeToMinutes(updatedCourse.endTime);
    if (startMins < 0 || endMins < 0 || endMins <= startMins) {
      const msg = 'End time must be after start time.';
      showToast(msg);
      return { ok: false, error: msg };
    }

    const otherCourses = courses.filter((c) => c.courseId !== courseId);
    const conflict = findCourseTimeConflict(updatedCourse, otherCourses);
    if (conflict) {
      const msg = `Time conflict with "${conflict.conflictingCourse}" on ${conflict.overlappingDays.join(', ')} (${conflict.timeRange}).`;
      showToast(msg);
      return { ok: false, error: msg };
    }

    const previousCourse = courses.find((c) => c.courseId === courseId);
    const nextCourses = courses.map((c) => (c.courseId === courseId ? updatedCourse : c));
    setCourses(nextCourses);

    setSchedule((prev) => {
      const hasLectureRow = prev.some((s) => s.courseId === courseId && s.type === 'class');
      const updatedSchedule = prev.map((s) => {
        if (s.courseId === courseId && s.type === 'class') {
          return {
            ...s,
            courseCode: updatedCourse.courseCode,
            title: updatedCourse.courseName,
            dayOfWeek: updatedCourse.days.join('/'),
            startTime: updatedCourse.startTime,
            endTime: updatedCourse.endTime,
            location: updatedCourse.classroom,
            building: updatedCourse.building,
          };
        }
        return s;
      });

      if (!hasLectureRow) {
        return [
          {
            scheduleId: `lec_${updatedCourse.courseId}`,
            courseId: updatedCourse.courseId,
            courseCode: updatedCourse.courseCode,
            title: updatedCourse.courseName,
            dayOfWeek: updatedCourse.days.join('/'),
            startTime: updatedCourse.startTime,
            endTime: updatedCourse.endTime,
            location: updatedCourse.classroom,
            building: updatedCourse.building,
            type: 'class',
            status: 'upcoming',
          },
          ...updatedSchedule,
        ];
      }
      return updatedSchedule;
    });

    const supabase = await getSupabaseClient();
    if (supabase && navigator.onLine && isAuthenticated) {
      await supabase
        .from('student_courses')
        .update({
          course_code: updatedCourse.courseCode,
          course_name: updatedCourse.courseName,
          credit_hours: updatedCourse.creditHours,
          instructor_name: updatedCourse.instructorName,
          classroom: updatedCourse.classroom,
          building: updatedCourse.building,
          days: updatedCourse.days,
          start_time: updatedCourse.startTime,
          end_time: updatedCourse.endTime,
          syllabus: updatedCourse.syllabus || '',
        })
        .eq('id', courseId);
    }

    showToast(`Updated ${updatedCourse.courseName}.`);
    const nameChanged =
      !previousCourse ||
      previousCourse.courseName.trim().toLowerCase() !== updatedCourse.courseName.trim().toLowerCase();
    if (nameChanged) {
      void refreshCourseRecommendations(nextCourses);
    }
    return { ok: true };
  };

  const deleteCourse = async (courseId: string) => {
    const nextCourses = courses.filter((c) => c.courseId !== courseId);
    setCourses(nextCourses);
    setSchedule((prev) => prev.filter((s) => s.courseId !== courseId));
    setCourseRecommendations((prev) =>
      prev.filter((g) =>
        nextCourses.some(
          (c) => c.courseName.trim().toLowerCase() === g.courseName.trim().toLowerCase()
        )
      )
    );

    const supabase = await getSupabaseClient();
    if (supabase && navigator.onLine) {
      await supabase.from('student_courses').delete().eq('id', courseId);
    }
    showToast('Course removed.');
    void refreshCourseRecommendations(nextCourses);
  };

  const addScheduleItem = async (item: ScheduleItem) => {
    setSchedule((prev) => [item, ...prev]);

    const supabase = await getSupabaseClient();
    if (supabase && navigator.onLine && isAuthenticated && item.type !== 'class') {
      await supabase.from('student_tasks').insert({
        id: item.scheduleId,
        student_id: student.studentId,
        course_id: item.courseId,
        course_code: item.courseCode || '',
        title: item.title,
        task_type: item.type,
        due_date: item.date || '',
        due_datetime: item.dueDateTime || '',
        start_time: item.startTime,
        end_time: item.endTime,
        location: item.location,
        building: item.building,
        description: item.description || '',
      });
    }
    pushNotification({
      title: 'Task Scheduled',
      message: `${item.title} added to your schedule (${item.date || item.dayOfWeek || 'Upcoming'}).`,
      category: 'academic',
      targetView: 'schedule',
      severity: 'success',
      playChime: false,
    });
  };

  const deleteScheduleItem = async (id: string) => {
    setSchedule((prev) => prev.filter((s) => s.scheduleId !== id));
    const supabase = await getSupabaseClient();
    if (supabase && navigator.onLine) {
      await supabase.from('student_tasks').delete().eq('id', id);
    }
    showToast('Schedule item removed.');
  };

  // --- COMMUNITY HUB ---
  const persistLocalEventsSnapshot = (nextEvents: CommunityEvent[]) => {
    if (typeof window === 'undefined') return;
    try {
      localStorage.setItem('campusx_events_live_v1', JSON.stringify(nextEvents));
    } catch {
      // ignore storage quota errors
    }
  };

  const broadcastPublishedEventToAllUsers = (evt: CommunityEvent) => {
    if (typeof window === 'undefined') return;
    const payload = { event: evt, publishedAt: Date.now() };
    try {
      localStorage.setItem('campusx_event_broadcast_v1', JSON.stringify(payload));
    } catch {
      // ignore
    }
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        const ch = new BroadcastChannel('campusx_global_events');
        ch.postMessage(payload);
        ch.close();
      }
    } catch {
      // ignore
    }
  };

  const submitEventProposal = async (eventData: Omit<CommunityEvent, 'eventId' | 'status'>) => {
    const newEvent: CommunityEvent = {
      ...eventData,
      eventId: `evt_${Date.now()}`,
      status: 'pending',
      submittedByStudentId: student.studentId,
    };
    setEvents((prev) => {
      const next = [newEvent, ...prev];
      persistLocalEventsSnapshot(next);
      return next;
    });

    const supabase = await getSupabaseClient();
    if (supabase && navigator.onLine) {
      await supabase.from('community_events').insert({
        id: newEvent.eventId,
        title: newEvent.title,
        description: newEvent.description,
        event_date: newEvent.eventDate,
        start_time: newEvent.startTime,
        end_time: newEvent.endTime,
        location: newEvent.location,
        organizer: newEvent.organizer,
        contact_info: newEvent.contactInfo,
        category: newEvent.category,
        status: 'pending',
        submitted_by: student.studentId,
      });
    }
    pushNotification({
      title: 'Event Proposal Submitted',
      message: `"${newEvent.title}" was sent to Admin for review & publishing.`,
      category: 'community',
      targetView: 'community',
      severity: 'info',
      playChime: false,
    });
  };

  const approveEvent = async (eventId: string) => {
    const res = await callProtectedAdminApi({
      action: 'update_event_status',
      eventId,
      status: 'approved',
    });
    if (!res.ok) return;
    const targetEvent = events.find((e) => e.eventId === eventId);
    const approvedItem: CommunityEvent | undefined = targetEvent
      ? { ...targetEvent, status: 'approved' }
      : undefined;

    setEvents((prev) => {
      const next = prev.map((e) =>
        e.eventId === eventId ? { ...e, status: 'approved' as const } : e
      );
      persistLocalEventsSnapshot(next);
      return next;
    });

    if (approvedItem) {
      broadcastPublishedEventToAllUsers(approvedItem);
    }

    pushNotification({
      id: `evt_admin_pub_${eventId}`,
      title: 'Event Published to All Users',
      message: approvedItem
        ? `"${approvedItem.title}" is now live and all students have been notified.`
        : 'Event published and broadcast to all students.',
      category: 'community',
      targetView: 'community',
      severity: 'success',
    });
  };

  const rejectEvent = async (eventId: string) => {
    const res = await callProtectedAdminApi({
      action: 'update_event_status',
      eventId,
      status: 'rejected',
    });
    if (!res.ok) return;
    setEvents((prev) => {
      const next = prev.map((e) =>
        e.eventId === eventId ? { ...e, status: 'rejected' as const } : e
      );
      persistLocalEventsSnapshot(next);
      return next;
    });
    showToast('Event rejected.');
  };

  const deleteEvent = async (eventId: string) => {
    const res = await callProtectedAdminApi({ action: 'delete_event', eventId });
    if (!res.ok) return;
    setEvents((prev) => {
      const next = prev.filter((e) => e.eventId !== eventId);
      persistLocalEventsSnapshot(next);
      return next;
    });
    showToast('Event deleted.');
  };

  // --- ANNOUNCEMENTS ---
  const addAnnouncement = async (data: Omit<Announcement, 'announcementId' | 'publishDate'>) => {
    const newAnc: Announcement = {
      ...data,
      announcementId: `anc_${Date.now()}`,
      publishDate: new Date().toISOString().split('T')[0],
    };
    const res = await callProtectedAdminApi({
      action: 'create_announcement',
      id: newAnc.announcementId,
      title: newAnc.title,
      content: newAnc.content,
      category: newAnc.category,
      publishDate: newAnc.publishDate,
      author: newAnc.author,
    });
    if (!res.ok) return;
    setAnnouncements((prev) => [newAnc, ...prev]);
    pushNotification({
      title: `New Announcement: ${newAnc.title}`,
      message: newAnc.content.slice(0, 140),
      category: 'campus',
      targetView: 'dashboard',
      severity: 'info',
    });
  };

  const deleteAnnouncement = async (id: string) => {
    const res = await callProtectedAdminApi({ action: 'delete_announcement', announcementId: id });
    if (!res.ok) return;
    setAnnouncements((prev) => prev.filter((a) => a.announcementId !== id));
    showToast('Announcement deleted.');
  };

  // --- PROBLEM REPORTS ---
  const submitCampusIncident = async (
    incidentData: Omit<CampusIncident, 'incidentId' | 'submittedAt' | 'status'>
  ): Promise<string> => {
    const newId = `rep_${Date.now()}`;
    const newIncident: CampusIncident = {
      ...incidentData,
      incidentId: newId,
      status: 'Submitted',
      submittedAt: new Date().toLocaleString(),
    };
    setCampusIncidents((prev) => [newIncident, ...prev]);

    const supabase = await getSupabaseClient();
    if (supabase && navigator.onLine) {
      await supabase.from('problem_reports').insert({
        id: newId,
        student_id: incidentData.studentId,
        student_name: incidentData.studentName,
        is_confidential: false,
        title: incidentData.title,
        description: incidentData.description,
        category: incidentData.category,
        priority: incidentData.priority,
        status: 'Submitted',
        building: incidentData.building,
        floor: incidentData.floor,
        room: incidentData.room,
        image_url: incidentData.imageUrl,
        assigned_department: incidentData.assignedDepartment,
      });
    }

    pushNotification({
      title: 'Problem Report Submitted',
      message: `"${incidentData.title}" was forwarded to ${incidentData.assignedDepartment}.`,
      category: 'campus',
      targetView: 'campus-vision',
      severity: 'success',
    });
    return newId;
  };

  const updateIncidentStatus = async (incidentId: string, status: IncidentStatus) => {
    const res = await callProtectedAdminApi({
      action: 'update_incident_status',
      incidentId,
      status,
    });
    if (!res.ok) return;
    const item = campusIncidents.find((inc) => inc.incidentId === incidentId);
    setCampusIncidents((prev) =>
      prev.map((inc) => (inc.incidentId === incidentId ? { ...inc, status } : inc))
    );
    pushNotification({
      title: `Report Status: ${status}`,
      message: item
        ? `Your report "${item.title}" is now marked as ${status}.`
        : `Report status updated to: ${status}`,
      category: 'campus',
      targetView: 'campus-vision',
      severity: 'info',
    });
  };

  const deleteCampusIncident = async (incidentId: string) => {
    const res = await callProtectedAdminApi({ action: 'delete_incident', incidentId });
    if (!res.ok) return;
    setCampusIncidents((prev) => prev.filter((inc) => inc.incidentId !== incidentId));
    showToast('Problem marked solved and removed.');
  };

  // --- PERMISSIONS: LOCATION & NOTIFICATIONS ---
  const requestLocationAccess = async () => {
    if (typeof window === 'undefined' || !('geolocation' in navigator)) {
      setLocationPermissionStatus('unsupported');
      showToast('Geolocation is not supported by this browser.');
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setUserCoordinates(coords);
        setLocationPermissionStatus('granted');
        const check = isInsideAsuCampus(coords.lat, coords.lng);
        if (check.inside) {
          setSimulatedLocation(check.nearestBuilding.code);
          showToast(`Inside ASU campus near Bldg ${check.nearestBuilding.code} (${check.nearestBuilding.nameEn})`);
        } else {
          showToast(`Live GPS active (${(check.distanceFromCenterMeters / 1000).toFixed(1)} km from ASU campus)`);
        }
      },
      (err) => {
        if (err && err.code === 1) {
          setLocationPermissionStatus('denied');
          showToast('Location permission denied. Enable Location in your browser settings.');
        } else {
          showToast('Could not read GPS signal right now. Make sure device location is turned on.');
        }
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 15000 }
    );
  };

  const requestNotificationPermission = async () => {
    if (typeof window === 'undefined') return;

    const isIframe = (() => {
      try {
        return window.self !== window.top;
      } catch {
        return true;
      }
    })();

    if (!('Notification' in window)) {
      const updated: NotificationPreferences = {
        ...notificationPrefs,
        permissionStatus: 'unsupported',
        inAppAlertsEnabled: true,
        blockReason: 'unsupported',
      };
      setNotificationPrefs(updated);
      localStorage.setItem(PREFS_KEY, JSON.stringify(updated));
      playAlertChime();
      showToast('Safari on this device requires "Add to Home Screen" for OS push — In-App Smart Alerts are now active!');
      return;
    }

    // IMPORTANT: Call Notification.requestPermission synchronously inside the user click handler for Safari compatibility!
    let result: NotificationPermission = Notification.permission;
    try {
      result = await new Promise<NotificationPermission>((resolve) => {
        try {
          const maybePromise = Notification.requestPermission((cbResult) => {
            resolve(cbResult);
          });
          if (maybePromise && typeof maybePromise.then === 'function') {
            maybePromise.then(resolve).catch(() => resolve(Notification.permission));
          }
        } catch {
          resolve(Notification.permission);
        }
      });
    } catch {
      result = Notification.permission;
    }

    const updated: NotificationPreferences = {
      ...notificationPrefs,
      permissionStatus: result as NotificationPreferences['permissionStatus'],
      inAppAlertsEnabled: true,
      blockReason: result === 'granted' ? 'none' : isIframe ? 'iframe' : 'denied',
    };
    setNotificationPrefs(updated);
    localStorage.setItem(PREFS_KEY, JSON.stringify(updated));

    if (result === 'granted') {
      playAlertChime();
      showToast('Push & In-App notifications enabled for 15m lectures and 48h/2h quizzes/exams.');
      await dispatchBrowserNotification(
        'CampusX — ASU Alerts Active',
        'Push notifications are enabled for walking warnings and exam/quiz deadlines.'
      );
    } else if (isIframe) {
      playAlertChime();
      showToast(
        'In-App Smart Alerts active! Your browser blocks OS popups inside embedded preview frames — open in a full tab to allow native OS popups.'
      );
    } else {
      playAlertChime();
      showToast(
        'Browser OS notifications are blocked in site settings — In-App Smart Alerts & alert chimes are now active!'
      );
    }
  };

  // Helper to check for unseen approved community events and notify the authenticated student once per event
  const notifyUnseenApprovedEvents = useCallback(
    (studentId: string, candidateEvents: CommunityEvent[]) => {
      if (!studentId || typeof window === 'undefined') return;
      const seenKey = `campusx_seen_approved_events_v1_${studentId}`;

      const readSeenIds = (): Set<string> => {
        try {
          const raw = localStorage.getItem(seenKey);
          if (raw) return new Set(JSON.parse(raw) as string[]);
        } catch {
          // ignore
        }
        const baseline = new Set(
          INITIAL_EVENTS.filter((e) => e.status === 'approved').map((e) => e.eventId)
        );
        try {
          localStorage.setItem(seenKey, JSON.stringify(Array.from(baseline)));
        } catch {
          // ignore
        }
        return baseline;
      };

      const seen = readSeenIds();
      let changed = false;
      for (const evt of candidateEvents) {
        if (evt.status !== 'approved' || !evt.eventId) continue;
        if (seen.has(evt.eventId)) continue;
        seen.add(evt.eventId);
        changed = true;
        pushNotification({
          id: `evt_live_${evt.eventId}`,
          title: `New Campus Event: ${evt.title}`,
          message: `${evt.eventDate} · ${evt.startTime} — ${evt.location}`,
          category: 'community',
          targetView: 'community',
          severity: 'info',
        });
      }
      if (changed) {
        try {
          localStorage.setItem(seenKey, JSON.stringify(Array.from(seen).slice(-200)));
        } catch {
          // ignore
        }
      }
    },
    [pushNotification]
  );

  // Effect A: Notify authenticated student whenever events state contains a newly approved event
  useEffect(() => {
    if (!isAuthenticated || !student.studentId || typeof window === 'undefined') return;
    const t0 = setTimeout(() => {
      notifyUnseenApprovedEvents(student.studentId, events);
    }, 0);
    return () => clearTimeout(t0);
  }, [isAuthenticated, student.studentId, events, notifyUnseenApprovedEvents]);

  // Effect B: Stable cross-tab BroadcastChannel + Supabase Realtime + periodic polling for new approved events
  useEffect(() => {
    if (!isAuthenticated || !student.studentId || typeof window === 'undefined') return;
    const activeStudentId = student.studentId;

    const handleIncomingBroadcast = (rawPayload: unknown) => {
      const payload = rawPayload as { event?: CommunityEvent } | null;
      const incoming = payload?.event;
      if (!incoming || incoming.status !== 'approved') return;
      setEvents((prev) => {
        const exists = prev.some((e) => e.eventId === incoming.eventId);
        return exists
          ? prev.map((e) => (e.eventId === incoming.eventId ? incoming : e))
          : [incoming, ...prev];
      });
      notifyUnseenApprovedEvents(activeStudentId, [incoming]);
    };

    let channel: BroadcastChannel | null = null;
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        channel = new BroadcastChannel('campusx_global_events');
        channel.onmessage = (ev) => handleIncomingBroadcast(ev.data);
      }
    } catch {
      // ignore
    }

    const onStorage = (ev: StorageEvent) => {
      if (ev.key === 'campusx_event_broadcast_v1' && ev.newValue) {
        try {
          handleIncomingBroadcast(JSON.parse(ev.newValue));
        } catch {
          // ignore
        }
      }
    };
    window.addEventListener('storage', onStorage);

    type SupabaseInstance = NonNullable<Awaited<ReturnType<typeof getSupabaseClient>>>;
    let disposed = false;
    let activeSupabase: SupabaseInstance | null = null;
    let realtimeChannel: ReturnType<SupabaseInstance['channel']> | null = null;

    const pollRemoteEvents = async () => {
      if (!isSupabaseConfigured() || !navigator.onLine) return;
      const supabase = activeSupabase || (await getSupabaseClient());
      if (!supabase || disposed) return;
      activeSupabase = supabase;
      try {
        const { data } = await supabase
          .from('community_events')
          .select('*')
          .order('created_at', { ascending: false });
        if (!data || !Array.isArray(data)) return;
        const mapped: CommunityEvent[] = data.map((row: Record<string, any>) => ({
          eventId: row.id,
          title: row.title,
          description: row.description,
          eventDate: row.event_date,
          startTime: row.start_time,
          endTime: row.end_time,
          location: row.location,
          organizer: row.organizer,
          contactInfo: row.contact_info,
          category: row.category,
          status: row.status,
          submittedByStudentId: row.submitted_by,
        }));
        setEvents((prev) => {
          const prevSig = prev.map((e) => `${e.eventId}:${e.status}`).join('|');
          const nextSig = mapped.map((e) => `${e.eventId}:${e.status}`).join('|');
          return prevSig === nextSig ? prev : mapped;
        });
        notifyUnseenApprovedEvents(activeStudentId, mapped);
      } catch {
        // ignore transient network errors
      }
    };

    if (isSupabaseConfigured()) {
      void getSupabaseClient().then((supabase) => {
        if (disposed || !supabase || typeof supabase.channel !== 'function') return;
        activeSupabase = supabase;
        try {
          realtimeChannel = supabase
            .channel(`campusx_events_live_${activeStudentId}`)
            .on(
              'postgres_changes',
              { event: '*', schema: 'public', table: 'community_events' },
              (payload: { new?: Record<string, any> }) => {
                const row = payload?.new;
                if (!row || row.status !== 'approved') return;
                const mappedEvent: CommunityEvent = {
                  eventId: row.id,
                  title: row.title,
                  description: row.description,
                  eventDate: row.event_date,
                  startTime: row.start_time,
                  endTime: row.end_time,
                  location: row.location,
                  organizer: row.organizer,
                  contactInfo: row.contact_info,
                  category: row.category,
                  status: 'approved',
                  submittedByStudentId: row.submitted_by,
                };
                handleIncomingBroadcast({ event: mappedEvent });
              }
            )
            .subscribe();
        } catch {
          // Realtime optional; polling fallback remains active
        }
      });
    }

    const pollInterval = setInterval(() => {
      void pollRemoteEvents();
    }, 25_000);

    const onWindowFocus = () => {
      void pollRemoteEvents();
    };
    window.addEventListener('focus', onWindowFocus);

    return () => {
      disposed = true;
      if (channel) channel.close();
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('focus', onWindowFocus);
      clearInterval(pollInterval);
      if (activeSupabase && realtimeChannel && typeof activeSupabase.removeChannel === 'function') {
        void activeSupabase.removeChannel(realtimeChannel);
      }
    };
  }, [isAuthenticated, student.studentId, notifyUnseenApprovedEvents]);

  const updateNotificationPrefs = (prefs: Partial<NotificationPreferences>) => {
    setNotificationPrefs((prev) => {
      const next = { ...prev, ...prefs };
      if (typeof window !== 'undefined') {
        localStorage.setItem(PREFS_KEY, JSON.stringify(next));
      }
      return next;
    });
    showToast('Notification preferences updated.');
  };

  const mhTokenRef = useRef<{ studentId: string; token: string } | null>(null);
  const announcedMhApptIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (!isAuthenticated || !student.studentId || typeof window === 'undefined') return;
    let active = true;
    const readKey = `campusx_read_mh_notifs_${student.studentId}`;

    const readStoredIds = (): Set<string> => {
      try {
        const raw = localStorage.getItem(readKey);
        return raw ? new Set(JSON.parse(raw) as string[]) : new Set();
      } catch {
        return new Set();
      }
    };

    const syncCounselingAppointments = async () => {
      try {
        let token =
          mhTokenRef.current?.studentId === student.studentId ? mhTokenRef.current.token : null;
        if (!token) {
          const authRes = await fetch('/api/mental-health/auth/session', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              studentId: student.studentId,
              universityId: student.universityId,
              email: student.email,
              fullName: student.fullName,
              faculty: student.faculty,
              phoneNumber: student.phoneNumber,
            }),
          });
          if (!authRes.ok) return;
          const authData = await authRes.json();
          if (!authData?.token) return;
          token = String(authData.token);
          mhTokenRef.current = { studentId: student.studentId, token };
        }

        const res = await fetch('/api/mental-health/support-requests', {
          headers: { Authorization: `Bearer ${token}` },
          cache: 'no-store',
        });
        if (!res.ok || !active) return;
        const data = await res.json();
        const appts: Array<{
          id: string;
          scheduledStart: string;
          locationOrLink: string;
          modality: string;
          status: string;
          studentVisibleNotes?: string | null;
        }> = Array.isArray(data?.appointments) ? data.appointments : [];

        const activeAppts = appts.filter(
          (a) => a.status === 'scheduled' || a.status === 'rescheduled'
        );
        if (activeAppts.length === 0) return;

        const readIds = readStoredIds();
        const incomingNotifs: NotificationItem[] = activeAppts.map((a) => {
          const notifId = `mh_appt_${a.id}`;
          const formattedDate = new Intl.DateTimeFormat('ar-JO', {
            timeZone: 'Asia/Amman',
            dateStyle: 'medium',
            timeStyle: 'short',
          }).format(new Date(a.scheduledStart));
          const modalityText = a.modality === 'online_session' ? 'أونلاين' : 'داخل الحرم الجامعي';
          return {
            id: notifId,
            title: 'تم جدولة موعد إرشاد نفسي',
            message: `${formattedDate} · ${modalityText} · ${a.locationOrLink}${
              a.studentVisibleNotes ? ` — ${a.studentVisibleNotes}` : ''
            }`,
            dateSent: formattedDate,
            category: 'system',
            isRead: readIds.has(notifId),
          };
        });

        let newlyArrived: NotificationItem | null = null;
        setNotifications((prev) => {
          const existingIds = new Set(prev.map((n) => n.id));
          const merged = prev.map((n) => {
            const fresh = incomingNotifs.find((item) => item.id === n.id);
            return fresh ? { ...fresh, isRead: n.isRead || fresh.isRead } : n;
          });
          const toPrepend = incomingNotifs.filter((item) => !existingIds.has(item.id));
          for (const item of toPrepend) {
            if (!item.isRead && !announcedMhApptIdsRef.current.has(item.id)) {
              announcedMhApptIdsRef.current.add(item.id);
              newlyArrived = item;
            }
          }
          return toPrepend.length > 0 ? [...toPrepend, ...merged] : merged;
        });

        if (newlyArrived) {
          const n = newlyArrived as NotificationItem;
          playAlertChime();
          showToast(`${n.title} — ${n.dateSent}`);
          void dispatchBrowserNotification(n.title, n.message);
        }
      } catch {
        // Silent background sync failure
      }
    };

    const t0 = setTimeout(() => {
      void syncCounselingAppointments();
    }, 800);
    const interval = setInterval(() => {
      void syncCounselingAppointments();
    }, 25000);
    const onFocus = () => {
      void syncCounselingAppointments();
    };
    window.addEventListener('focus', onFocus);

    return () => {
      active = false;
      clearTimeout(t0);
      clearInterval(interval);
      window.removeEventListener('focus', onFocus);
    };
  }, [
    isAuthenticated,
    student.studentId,
    student.universityId,
    student.email,
    student.fullName,
    student.faculty,
    student.phoneNumber,
    dispatchBrowserNotification,
    playAlertChime,
    showToast,
  ]);

  const markNotificationRead = (id: string) => {
    if (id.startsWith('mh_appt_') && student.studentId && typeof window !== 'undefined') {
      const readKey = `campusx_read_mh_notifs_${student.studentId}`;
      try {
        const raw = localStorage.getItem(readKey);
        const set = new Set<string>(raw ? (JSON.parse(raw) as string[]) : []);
        set.add(id);
        localStorage.setItem(readKey, JSON.stringify(Array.from(set)));
      } catch {
        // ignore
      }
    }
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, isRead: true } : n)));
  };

  const markAllNotificationsRead = () => {
    if (student.studentId && typeof window !== 'undefined') {
      const readKey = `campusx_read_mh_notifs_${student.studentId}`;
      try {
        const raw = localStorage.getItem(readKey);
        const set = new Set<string>(raw ? (JSON.parse(raw) as string[]) : []);
        notifications.forEach((n) => {
          if (n.id.startsWith('mh_appt_')) set.add(n.id);
        });
        localStorage.setItem(readKey, JSON.stringify(Array.from(set)));
      } catch {
        // ignore
      }
    }
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
  };

  const clearNotifications = () => {
    setNotifications([]);
    if (student.studentId && typeof window !== 'undefined') {
      try {
        localStorage.removeItem(`campusx_notifications_v2_${student.studentId}`);
      } catch {
        // ignore
      }
    }
  };

  const t = translations.en;

  return (
    <StoreContext.Provider
      value={{
        activeView,
        setActiveView,
        language,
        setLanguage,
        t,
        isAuthReady,
        isAuthenticated,
        student,
        registerStudent,
        loginStudent,
        changeStudentPassword,
        requestPasswordReset,
        logoutStudent,
        updateStudent,
        completeOnboarding,
        isAdminAuthenticated,
        currentAdmin,
        loginAdmin,
        logoutAdmin,
        studentsDirectory,
        adminUpdateStudent,
        adminDeleteStudent,
        adminAccounts,
        createAdminAccount,
        deleteAdminAccount,
        counselorAccounts,
        isLoadingCounselors,
        counselorsError,
        refreshCounselorAccounts,
        createCounselorAccountAdmin,
        updateCounselorAccountAdmin,
        deleteCounselorAccountAdmin,
        courses,
        addCourse,
        addCoursesBatch,
        updateCourse,
        deleteCourse,
        schedule,
        addScheduleItem,
        deleteScheduleItem,
        courseRecommendations,
        isLoadingRecommendations,
        refreshCourseRecommendations,
        events,
        submitEventProposal,
        approveEvent,
        rejectEvent,
        deleteEvent,
        announcements,
        addAnnouncement,
        deleteAnnouncement,
        campusIncidents,
        submitCampusIncident,
        updateIncidentStatus,
        deleteCampusIncident,
        userCoordinates,
        locationPermissionStatus,
        requestLocationAccess,
        simulatedLocation,
        setSimulatedLocation,
        walkingSpeed,
        setWalkingSpeed,
        campusWeather,
        refreshCampusWeather,
        notifications,
        pushNotification,
        markNotificationRead,
        markAllNotificationsRead,
        clearNotifications,
        notificationPrefs,
        updateNotificationPrefs,
        requestNotificationPermission,
        isOffline,
        lastSyncTime,
        isNotificationDrawerOpen,
        setIsNotificationDrawerOpen,
        toastMessage,
        toastSeverity,
        showToast,
        clearToast,
        supabaseConnected,
      }}
    >
      {children}
    </StoreContext.Provider>
  );
}

export function useStore() {
  const context = useContext(StoreContext);
  if (!context) {
    throw new Error('useStore must be used within a StoreProvider');
  }
  return context;
}

export { ASU_BUILDINGS };
