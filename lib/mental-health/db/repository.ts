import crypto from 'node:crypto';
import {
  AppointmentRecord,
  AuditLogEntry,
  ChatSessionItem,
  CheckInEntry,
  CheckInMood,
  ConsentRecord,
  CounselorAccountRecord,
  CounselorPublicProfile,
  DecryptedChatMessage,
  FollowUpRecord,
  MHLanguage,
  MentalHealthProfile,
  SafetyEventRecord,
  SafetyRoute,
  SafetyWorkflowStatus,
  SignalCategory,
  SupportRequestRecord,
  WellnessResource,
} from '@/lib/mental-health/types';
import {
  decryptSensitiveText,
  encryptSensitiveText,
} from '@/lib/mental-health/security/encryption';
import {
  getSupabaseServerClient,
  isSupabaseServerConfigured,
  isSupabaseUrlConfigured,
} from '@/lib/mental-health/db/supabase-server';
import { DEFAULT_APPROVED_RESOURCES } from '@/lib/mental-health/knowledge/approved-resources';
import { CURRENT_CONSENT_VERSION } from '@/lib/mental-health/validation/schemas';

export type StorageMode = 'supabase' | 'local-preview';

interface MemoryStore {
  consents: ConsentRecord[];
  profiles: Map<string, MentalHealthProfile>;
  sessions: Map<string, ChatSessionItem>;
  messages: Map<
    string,
    Array<{
      id: string;
      sessionId: string;
      studentId: string;
      sender: 'student' | 'assistant' | 'system';
      contentEncrypted: string;
      iv: string;
      tag: string;
      routeType: SafetyRoute | null;
      metadata: DecryptedChatMessage['metadata'];
      createdAt: string;
    }>
  >;
  summaries: Map<
    string,
    {
      id: string;
      sessionId: string;
      studentId: string;
      summaryEncrypted: string;
      iv: string;
      tag: string;
      studentApprovedForSharing: boolean;
      createdAt: string;
      updatedAt: string;
    }
  >;
  safetyEvents: Map<string, SafetyEventRecord>;
  supportRequests: Map<string, SupportRequestRecord>;
  counselors: Map<string, CounselorAccountRecord>;
  appointments: Map<string, AppointmentRecord>;
  followUps: Map<string, FollowUpRecord>;
  resources: Map<string, WellnessResource>;
  auditLogs: AuditLogEntry[];
  studentContacts: Map<
    string,
    {
      fullName: string;
      universityId: string;
      email: string;
      phoneNumber: string;
      faculty: string;
    }
  >;
}

const globalForMH = globalThis as unknown as { __campusxMHStore?: MemoryStore };

function getMemoryStore(): MemoryStore {
  if (!globalForMH.__campusxMHStore) {
    const resourcesMap = new Map<string, WellnessResource>();
    for (const r of DEFAULT_APPROVED_RESOURCES) {
      resourcesMap.set(r.id, r);
    }
    globalForMH.__campusxMHStore = {
      consents: [],
      profiles: new Map(),
      sessions: new Map(),
      messages: new Map(),
      summaries: new Map(),
      safetyEvents: new Map(),
      supportRequests: new Map(),
      counselors: new Map(),
      appointments: new Map(),
      followUps: new Map(),
      resources: resourcesMap,
      auditLogs: [],
      studentContacts: new Map(),
    };
  }
  return globalForMH.__campusxMHStore;
}

export function getStorageMode(): StorageMode {
  return isSupabaseServerConfigured() ? 'supabase' : 'local-preview';
}

export function cacheStudentContactMeta(
  studentId: string,
  info: {
    fullName: string;
    universityId: string;
    email: string;
    phoneNumber: string;
    faculty: string;
  }
): void {
  getMemoryStore().studentContacts.set(studentId, info);
}

export async function verifyStudentIdentityInDb(
  studentId: string,
  universityId: string,
  email: string
): Promise<{
  verified: boolean;
  fullName?: string;
  faculty?: string;
  phoneNumber?: string;
}> {
  const sb = getSupabaseServerClient();
  if (!sb) {
    return { verified: true };
  }
  try {
    const { data, error } = await sb
      .from('students')
      .select('id, university_id, email, full_name, faculty, phone_number')
      .eq('id', studentId)
      .limit(1);

    if (error || !data || data.length === 0) {
      // Allow newly created/offline-synced student if students table isn't populated yet
      return { verified: true };
    }
    const row = data[0];
    const matches =
      String(row.email || '').toLowerCase() === email.toLowerCase() &&
      String(row.university_id || '') === universityId;
    return {
      verified: matches,
      fullName: row.full_name,
      faculty: row.faculty,
      phoneNumber: row.phone_number,
    };
  } catch {
    return { verified: true };
  }
}

// ----------------------------------------------------------------------------
// AUDIT LOGS (Metadata only — never stores chat content or secrets)
// ----------------------------------------------------------------------------
export async function recordAuditLog(entry: {
  actorRole: 'student' | 'counselor' | 'supervisor' | 'system';
  actorId: string;
  action: string;
  resourceType: string;
  resourceId?: string | null;
  metadata?: Record<string, unknown>;
}): Promise<void> {
  const id = crypto.randomUUID();
  const createdAt = new Date().toISOString();
  const safeMeta = entry.metadata ?? {};

  const sb = getSupabaseServerClient();
  if (sb) {
    try {
      await sb.from('audit_logs').insert({
        id,
        actor_role: entry.actorRole,
        actor_id: entry.actorId,
        action: entry.action,
        resource_type: entry.resourceType,
        resource_id: entry.resourceId ?? null,
        metadata: safeMeta,
      });
      return;
    } catch {
      // fall through to memory backup if table not yet migrated
    }
  }

  getMemoryStore().auditLogs.unshift({
    id,
    actorRole: entry.actorRole,
    actorId: entry.actorId,
    action: entry.action,
    resourceType: entry.resourceType,
    resourceId: entry.resourceId ?? null,
    metadata: safeMeta,
    createdAt,
  });
}

// ----------------------------------------------------------------------------
// CONSENT & PROFILE
// ----------------------------------------------------------------------------
function cacheConsentInMemory(record: ConsentRecord): void {
  const store = getMemoryStore();
  store.consents = [
    record,
    ...store.consents.filter((c) => c.studentId !== record.studentId),
  ];
}

export async function getActiveConsent(studentId: string): Promise<ConsentRecord | null> {
  const sb = getSupabaseServerClient();
  if (sb) {
    const { data, error } = await sb
      .from('mental_health_consents')
      .select('*')
      .eq('student_id', studentId)
      .is('withdrawn_at', null)
      .order('accepted_at', { ascending: false })
      .limit(1);
    if (!error && data && data.length > 0) {
      const r = data[0];
      const mapped: ConsentRecord = {
        id: r.id,
        studentId: r.student_id,
        consentVersion: r.consent_version,
        acceptedSupportScope: Boolean(r.accepted_support_scope),
        acceptedPrivacyNotice: Boolean(r.accepted_privacy_notice),
        allowLongTermSummary: Boolean(r.allow_long_term_summary),
        acceptedAt: r.accepted_at,
        withdrawnAt: r.withdrawn_at,
      };
      cacheConsentInMemory(mapped);
      return mapped;
    }
    if (!error) {
      return null;
    }
    // Transient Supabase read error: use cached consent if available, otherwise throw so API returns 503 instead of false hasActiveConsent=false
    const cached = getMemoryStore()
      .consents.filter((c) => c.studentId === studentId && !c.withdrawnAt)
      .sort((a, b) => b.acceptedAt.localeCompare(a.acceptedAt))[0];
    if (cached) return cached;
    throw new Error(`Consent lookup failed: ${error.message || 'transient database error'}`);
  }

  const found = getMemoryStore()
    .consents.filter((c) => c.studentId === studentId && !c.withdrawnAt)
    .sort((a, b) => b.acceptedAt.localeCompare(a.acceptedAt))[0];
  return found || null;
}

export async function saveConsent(params: {
  studentId: string;
  acceptedSupportScope: boolean;
  acceptedPrivacyNotice: boolean;
  allowLongTermSummary: boolean;
  preferredLanguage: MHLanguage;
}): Promise<ConsentRecord> {
  const now = new Date().toISOString();
  const record: ConsentRecord = {
    id: crypto.randomUUID(),
    studentId: params.studentId,
    consentVersion: CURRENT_CONSENT_VERSION,
    acceptedSupportScope: params.acceptedSupportScope,
    acceptedPrivacyNotice: params.acceptedPrivacyNotice,
    allowLongTermSummary: params.allowLongTermSummary,
    acceptedAt: now,
    withdrawnAt: null,
  };

  const sb = getSupabaseServerClient();
  if (sb) {
    const payload = {
      id: record.id,
      student_id: record.studentId,
      consent_version: record.consentVersion,
      accepted_support_scope: record.acceptedSupportScope,
      accepted_privacy_notice: record.acceptedPrivacyNotice,
      allow_long_term_summary: record.allowLongTermSummary,
      accepted_at: record.acceptedAt,
    };
    let { error } = await sb.from('mental_health_consents').insert(payload);
    if (error) {
      // Single retry for transient network hiccups
      const retry = await sb.from('mental_health_consents').insert(payload);
      error = retry.error;
    }
    if (error) {
      throw new Error(`Could not persist consent record: ${error.message}`);
    }
    cacheConsentInMemory(record);
    await upsertProfilePreferences(params.studentId, {
      preferredLanguage: params.preferredLanguage,
      allowLongTermMemory: params.allowLongTermSummary,
    });
    return record;
  }

  cacheConsentInMemory(record);
  await upsertProfilePreferences(params.studentId, {
    preferredLanguage: params.preferredLanguage,
    allowLongTermMemory: params.allowLongTermSummary,
  });
  return record;
}

export async function withdrawConsent(studentId: string): Promise<void> {
  const now = new Date().toISOString();
  const sb = getSupabaseServerClient();
  if (sb) {
    await sb
      .from('mental_health_consents')
      .update({ withdrawn_at: now })
      .eq('student_id', studentId)
      .is('withdrawn_at', null);
    await sb
      .from('mental_health_profiles')
      .update({ allow_long_term_memory: false })
      .eq('student_id', studentId);
  }

  const store = getMemoryStore();
  store.consents = store.consents.map((c) =>
    c.studentId === studentId && !c.withdrawnAt ? { ...c, withdrawnAt: now } : c
  );
  const existingProfile = store.profiles.get(studentId);
  if (existingProfile) {
    existingProfile.allowLongTermMemory = false;
  }
}

export async function getOrCreateProfile(studentId: string): Promise<MentalHealthProfile> {
  const sb = getSupabaseServerClient();
  if (sb) {
    const { data, error } = await sb
      .from('mental_health_profiles')
      .select('*')
      .eq('student_id', studentId)
      .limit(1);
    if (!error && data && data.length > 0) {
      const r = data[0];
      return {
        id: r.id,
        studentId: r.student_id,
        preferredLanguage: r.preferred_language === 'en' ? 'en' : 'ar',
        allowLongTermMemory: Boolean(r.allow_long_term_memory),
        latestCheckInMood: r.latest_check_in_mood,
        latestCheckInNote: r.latest_check_in_note,
        latestCheckInAt: r.latest_check_in_at,
        checkInHistory: Array.isArray(r.check_in_history) ? r.check_in_history : [],
      };
    }
    if (!error) {
      const id = crypto.randomUUID();
      await sb.from('mental_health_profiles').insert({
        id,
        student_id: studentId,
        preferred_language: 'ar',
        allow_long_term_memory: false,
      });
      return {
        id,
        studentId,
        preferredLanguage: 'ar',
        allowLongTermMemory: false,
        latestCheckInMood: null,
        latestCheckInNote: null,
        latestCheckInAt: null,
        checkInHistory: [],
      };
    }
  }

  const store = getMemoryStore();
  let profile = store.profiles.get(studentId);
  if (!profile) {
    profile = {
      id: crypto.randomUUID(),
      studentId,
      preferredLanguage: 'ar',
      allowLongTermMemory: false,
      latestCheckInMood: null,
      latestCheckInNote: null,
      latestCheckInAt: null,
      checkInHistory: [],
    };
    store.profiles.set(studentId, profile);
  }
  return profile;
}

export async function upsertProfilePreferences(
  studentId: string,
  updates: {
    preferredLanguage?: MHLanguage;
    allowLongTermMemory?: boolean;
  }
): Promise<MentalHealthProfile> {
  const current = await getOrCreateProfile(studentId);
  const next: MentalHealthProfile = {
    ...current,
    preferredLanguage: updates.preferredLanguage ?? current.preferredLanguage,
    allowLongTermMemory: updates.allowLongTermMemory ?? current.allowLongTermMemory,
  };

  const sb = getSupabaseServerClient();
  if (sb) {
    await sb
      .from('mental_health_profiles')
      .upsert(
        {
          id: next.id,
          student_id: studentId,
          preferred_language: next.preferredLanguage,
          allow_long_term_memory: next.allowLongTermMemory,
        },
        { onConflict: 'student_id' }
      );
  }

  getMemoryStore().profiles.set(studentId, next);
  return next;
}

export async function saveDailyCheckIn(
  studentId: string,
  mood: CheckInMood,
  note?: string
): Promise<MentalHealthProfile> {
  const current = await getOrCreateProfile(studentId);
  const now = new Date().toISOString();
  const entry: CheckInEntry = {
    mood,
    note: note || undefined,
    createdAt: now,
  };
  const nextHistory = [entry, ...current.checkInHistory].slice(0, 14);
  const next: MentalHealthProfile = {
    ...current,
    latestCheckInMood: mood,
    latestCheckInNote: note || null,
    latestCheckInAt: now,
    checkInHistory: nextHistory,
  };

  const sb = getSupabaseServerClient();
  if (sb) {
    await sb
      .from('mental_health_profiles')
      .upsert(
        {
          id: next.id,
          student_id: studentId,
          preferred_language: next.preferredLanguage,
          allow_long_term_memory: next.allowLongTermMemory,
          latest_check_in_mood: mood,
          latest_check_in_note: note || null,
          latest_check_in_at: now,
          check_in_history: nextHistory,
        },
        { onConflict: 'student_id' }
      );
  }

  getMemoryStore().profiles.set(studentId, next);
  return next;
}

// ----------------------------------------------------------------------------
// CHAT SESSIONS & ENCRYPTED MESSAGES
// ----------------------------------------------------------------------------
export async function listStudentSessions(studentId: string): Promise<ChatSessionItem[]> {
  const sb = getSupabaseServerClient();
  if (sb) {
    const { data, error } = await sb
      .from('chat_sessions')
      .select('*')
      .eq('student_id', studentId)
      .neq('status', 'deleted')
      .order('last_message_at', { ascending: false })
      .limit(50);

    if (!error && data) {
      return data.map((r) => ({
        id: r.id,
        studentId: r.student_id,
        neutralTitle: r.neutral_title,
        language: r.language === 'en' ? 'en' : 'ar',
        status: r.status,
        lastRoute: r.last_route,
        messageCount: r.message_count ?? 0,
        lastMessageAt: r.last_message_at,
        createdAt: r.created_at,
      }));
    }
  }

  return Array.from(getMemoryStore().sessions.values())
    .filter((s) => s.studentId === studentId && s.status !== 'deleted')
    .sort((a, b) => b.lastMessageAt.localeCompare(a.lastMessageAt));
}

export async function createChatSession(params: {
  studentId: string;
  language: MHLanguage;
  neutralTitle?: string;
}): Promise<ChatSessionItem> {
  const now = new Date().toISOString();
  const title =
    params.neutralTitle?.trim() ||
    (params.language === 'ar' ? 'مساحة حديث خاصة' : 'Private Check-In Session');

  const session: ChatSessionItem = {
    id: crypto.randomUUID(),
    studentId: params.studentId,
    neutralTitle: title,
    language: params.language,
    status: 'active',
    lastRoute: 'initial_support',
    messageCount: 0,
    lastMessageAt: now,
    createdAt: now,
  };

  const sb = getSupabaseServerClient();
  if (sb) {
    const { error } = await sb.from('chat_sessions').insert({
      id: session.id,
      student_id: session.studentId,
      neutral_title: session.neutralTitle,
      language: session.language,
      status: session.status,
      last_route: session.lastRoute,
      message_count: 0,
      last_message_at: now,
    });
    if (!error) return session;
  }

  getMemoryStore().sessions.set(session.id, session);
  return session;
}

export async function getStudentSessionById(
  sessionId: string,
  studentId: string
): Promise<ChatSessionItem | null> {
  const sb = getSupabaseServerClient();
  if (sb) {
    const { data, error } = await sb
      .from('chat_sessions')
      .select('*')
      .eq('id', sessionId)
      .eq('student_id', studentId)
      .neq('status', 'deleted')
      .limit(1);
    if (!error && data && data.length > 0) {
      const r = data[0];
      return {
        id: r.id,
        studentId: r.student_id,
        neutralTitle: r.neutral_title,
        language: r.language === 'en' ? 'en' : 'ar',
        status: r.status,
        lastRoute: r.last_route,
        messageCount: r.message_count ?? 0,
        lastMessageAt: r.last_message_at,
        createdAt: r.created_at,
      };
    }
    if (!error) return null;
  }

  const found = getMemoryStore().sessions.get(sessionId);
  if (!found || found.studentId !== studentId || found.status === 'deleted') return null;
  return found;
}

export async function updateSessionMeta(
  sessionId: string,
  studentId: string,
  updates: Partial<Pick<ChatSessionItem, 'neutralTitle' | 'lastRoute' | 'messageCount' | 'lastMessageAt'>>
): Promise<ChatSessionItem | null> {
  const existing = await getStudentSessionById(sessionId, studentId);
  if (!existing) return null;

  const updated: ChatSessionItem = {
    ...existing,
    neutralTitle: updates.neutralTitle ?? existing.neutralTitle,
    lastRoute: updates.lastRoute ?? existing.lastRoute,
    messageCount: updates.messageCount ?? existing.messageCount,
    lastMessageAt: updates.lastMessageAt ?? existing.lastMessageAt,
  };

  const sb = getSupabaseServerClient();
  if (sb) {
    await sb
      .from('chat_sessions')
      .update({
        neutral_title: updated.neutralTitle,
        last_route: updated.lastRoute,
        message_count: updated.messageCount,
        last_message_at: updated.lastMessageAt,
      })
      .eq('id', sessionId)
      .eq('student_id', studentId);
  }

  getMemoryStore().sessions.set(sessionId, updated);
  return updated;
}

export async function deleteStudentSession(
  sessionId: string,
  studentId: string
): Promise<boolean> {
  const existing = await getStudentSessionById(sessionId, studentId);
  if (!existing) return false;

  const sb = getSupabaseServerClient();
  if (sb) {
    await sb
      .from('chat_sessions')
      .delete()
      .eq('id', sessionId)
      .eq('student_id', studentId);
  }

  const store = getMemoryStore();
  store.sessions.delete(sessionId);
  store.messages.delete(sessionId);
  return true;
}

export async function deleteAllStudentSessions(studentId: string): Promise<number> {
  const sessions = await listStudentSessions(studentId);
  const sb = getSupabaseServerClient();
  if (sb) {
    await sb.from('chat_sessions').delete().eq('student_id', studentId);
  }
  const store = getMemoryStore();
  for (const s of sessions) {
    store.sessions.delete(s.id);
    store.messages.delete(s.id);
  }
  return sessions.length;
}

export async function appendEncryptedMessage(params: {
  sessionId: string;
  studentId: string;
  sender: 'student' | 'assistant' | 'system';
  plaintext: string;
  routeType: SafetyRoute | null;
  metadata?: DecryptedChatMessage['metadata'];
}): Promise<DecryptedChatMessage> {
  const id = crypto.randomUUID();
  const createdAt = new Date().toISOString();
  const enc = encryptSensitiveText(params.plaintext);

  const sb = getSupabaseServerClient();
  if (sb) {
    const { error } = await sb.from('chat_messages').insert({
      id,
      session_id: params.sessionId,
      student_id: params.studentId,
      sender: params.sender,
      content_encrypted: enc.ciphertext,
      encryption_iv: enc.iv,
      encryption_tag: enc.tag,
      route_type: params.routeType,
      metadata: params.metadata ?? {},
      created_at: createdAt,
    });
    if (!error) {
      return {
        id,
        sessionId: params.sessionId,
        studentId: params.studentId,
        sender: params.sender,
        content: params.plaintext,
        routeType: params.routeType,
        metadata: params.metadata,
        createdAt,
      };
    }
  }

  const store = getMemoryStore();
  const list = store.messages.get(params.sessionId) || [];
  list.push({
    id,
    sessionId: params.sessionId,
    studentId: params.studentId,
    sender: params.sender,
    contentEncrypted: enc.ciphertext,
    iv: enc.iv,
    tag: enc.tag,
    routeType: params.routeType,
    metadata: params.metadata,
    createdAt,
  });
  store.messages.set(params.sessionId, list);

  return {
    id,
    sessionId: params.sessionId,
    studentId: params.studentId,
    sender: params.sender,
    content: params.plaintext,
    routeType: params.routeType,
    metadata: params.metadata,
    createdAt,
  };
}

export async function listSessionMessages(
  sessionId: string,
  studentId: string,
  limit = 60
): Promise<DecryptedChatMessage[]> {
  const sb = getSupabaseServerClient();
  if (sb) {
    const { data, error } = await sb
      .from('chat_messages')
      .select('*')
      .eq('session_id', sessionId)
      .eq('student_id', studentId)
      .order('created_at', { ascending: true })
      .limit(limit);

    if (!error && data) {
      return data.map((r) => ({
        id: r.id,
        sessionId: r.session_id,
        studentId: r.student_id,
        sender: r.sender,
        content: decryptSensitiveText({
          ciphertext: r.content_encrypted,
          iv: r.encryption_iv,
          tag: r.encryption_tag,
        }),
        routeType: r.route_type,
        metadata: r.metadata || undefined,
        createdAt: r.created_at,
      }));
    }
  }

  const list = (getMemoryStore().messages.get(sessionId) || [])
    .filter((m) => m.studentId === studentId)
    .slice(-limit);

  return list.map((m) => ({
    id: m.id,
    sessionId: m.sessionId,
    studentId: m.studentId,
    sender: m.sender,
    content: decryptSensitiveText({
      ciphertext: m.contentEncrypted,
      iv: m.iv,
      tag: m.tag,
    }),
    routeType: m.routeType,
    metadata: m.metadata,
    createdAt: m.createdAt,
  }));
}

export async function saveEncryptedSummary(params: {
  sessionId: string;
  studentId: string;
  summaryText: string;
  studentApprovedForSharing: boolean;
}): Promise<void> {
  const enc = encryptSensitiveText(params.summaryText);
  const now = new Date().toISOString();
  const id = crypto.randomUUID();

  const sb = getSupabaseServerClient();
  if (sb) {
    await sb.from('conversation_summaries').insert({
      id,
      session_id: params.sessionId,
      student_id: params.studentId,
      summary_encrypted: enc.ciphertext,
      encryption_iv: enc.iv,
      encryption_tag: enc.tag,
      student_approved_for_sharing: params.studentApprovedForSharing,
    });
    return;
  }

  getMemoryStore().summaries.set(params.sessionId, {
    id,
    sessionId: params.sessionId,
    studentId: params.studentId,
    summaryEncrypted: enc.ciphertext,
    iv: enc.iv,
    tag: enc.tag,
    studentApprovedForSharing: params.studentApprovedForSharing,
    createdAt: now,
    updatedAt: now,
  });
}

// ----------------------------------------------------------------------------
// SAFETY EVENTS
// ----------------------------------------------------------------------------
export async function createSafetyEvent(params: {
  sessionId: string | null;
  studentId: string;
  signalCategory: SignalCategory;
  routeTriggered: 'professional_referral' | 'crisis_response';
  workflowStatus: SafetyWorkflowStatus;
  detectionSource: 'rule_engine' | 'model_classification' | 'hybrid_rule_and_model';
}): Promise<SafetyEventRecord> {
  const now = new Date().toISOString();
  const event: SafetyEventRecord = {
    id: crypto.randomUUID(),
    sessionId: params.sessionId,
    studentId: params.studentId,
    signalCategory: params.signalCategory,
    routeTriggered: params.routeTriggered,
    workflowStatus: params.workflowStatus,
    assignedCounselorId: null,
    detectionSource: params.detectionSource,
    reviewNotes: null,
    createdAt: now,
    updatedAt: now,
  };

  const sb = getSupabaseServerClient();
  if (sb) {
    const { error } = await sb.from('safety_events').insert({
      id: event.id,
      session_id: event.sessionId,
      student_id: event.studentId,
      signal_category: event.signalCategory,
      route_triggered: event.routeTriggered,
      workflow_status: event.workflowStatus,
      detection_source: event.detectionSource,
    });
    if (!error) return event;
  }

  getMemoryStore().safetyEvents.set(event.id, event);
  return event;
}

export async function listSafetyEvents(): Promise<SafetyEventRecord[]> {
  const sb = getSupabaseServerClient();
  if (sb) {
    const { data, error } = await sb
      .from('safety_events')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(100);
    if (error) {
      console.error('[MH] listSafetyEvents failed:', error.code, error.message);
      throw new Error(`Failed to load safety events from database (${error.code || 'db_error'}).`);
    }
    return (data || []).map((r) => ({
      id: r.id,
      sessionId: r.session_id,
      studentId: r.student_id,
      signalCategory: r.signal_category,
      routeTriggered: r.route_triggered,
      workflowStatus: r.workflow_status,
      assignedCounselorId: r.assigned_counselor_id,
      detectionSource: r.detection_source,
      reviewNotes: r.review_notes,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    }));
  }

  return Array.from(getMemoryStore().safetyEvents.values()).sort((a, b) =>
    b.createdAt.localeCompare(a.createdAt)
  );
}

export async function updateSafetyEventStatus(params: {
  id: string;
  workflowStatus: SafetyWorkflowStatus;
  counselorId: string;
  reviewNotes?: string;
}): Promise<SafetyEventRecord | null> {
  const now = new Date().toISOString();
  const sb = getSupabaseServerClient();
  if (sb) {
    const { data, error } = await sb
      .from('safety_events')
      .update({
        workflow_status: params.workflowStatus,
        assigned_counselor_id: params.counselorId,
        review_notes: params.reviewNotes ?? null,
        updated_at: now,
      })
      .eq('id', params.id)
      .select('*');

    if (!error && data && data.length > 0) {
      const r = data[0];
      return {
        id: r.id,
        sessionId: r.session_id,
        studentId: r.student_id,
        signalCategory: r.signal_category,
        routeTriggered: r.route_triggered,
        workflowStatus: r.workflow_status,
        assignedCounselorId: r.assigned_counselor_id,
        detectionSource: r.detection_source,
        reviewNotes: r.review_notes,
        createdAt: r.created_at,
        updatedAt: r.updated_at,
      };
    }
  }

  const existing = getMemoryStore().safetyEvents.get(params.id);
  if (!existing) return null;
  const updated: SafetyEventRecord = {
    ...existing,
    workflowStatus: params.workflowStatus,
    assignedCounselorId: params.counselorId,
    reviewNotes: params.reviewNotes ?? existing.reviewNotes,
    updatedAt: now,
  };
  getMemoryStore().safetyEvents.set(params.id, updated);
  return updated;
}

// ----------------------------------------------------------------------------
// SUPPORT REQUESTS (Consent-verified — NEVER exposes full chat history)
// ----------------------------------------------------------------------------
async function resolveStudentContactForCounselor(studentId: string) {
  const cached = getMemoryStore().studentContacts.get(studentId);
  const sb = getSupabaseServerClient();
  if (sb) {
    try {
      const { data } = await sb
        .from('students')
        .select('full_name, university_id, email, phone_number, faculty')
        .eq('id', studentId)
        .limit(1);
      if (data && data.length > 0) {
        return {
          fullName: data[0].full_name,
          universityId: data[0].university_id,
          email: data[0].email,
          phoneNumber: data[0].phone_number || '',
          faculty: data[0].faculty || '',
        };
      }
    } catch {
      // fall through
    }
  }
  return cached || null;
}

export async function createSupportRequest(params: {
  studentId: string;
  sessionId?: string | null;
  topicCategory: SupportRequestRecord['topicCategory'];
  urgencyLevel: SupportRequestRecord['urgencyLevel'];
  preferredContactMethod: SupportRequestRecord['preferredContactMethod'];
  preferredTimeWindow: string;
  studentMessage: string;
  sharedSummary?: string | null;
  consentShareContact: boolean;
  consentShareSummary: boolean;
}): Promise<SupportRequestRecord> {
  const now = new Date().toISOString();
  const approvedSummary = params.consentShareSummary ? params.sharedSummary?.trim() || null : null;

  const record: SupportRequestRecord = {
    id: crypto.randomUUID(),
    studentId: params.studentId,
    sessionId: params.sessionId ?? null,
    counselorId: null,
    topicCategory: params.topicCategory,
    urgencyLevel: params.urgencyLevel,
    preferredContactMethod: params.preferredContactMethod,
    preferredTimeWindow: params.preferredTimeWindow,
    studentMessage: params.studentMessage,
    sharedSummary: approvedSummary,
    consentShareContact: params.consentShareContact,
    consentShareSummary: params.consentShareSummary,
    status: 'pending_review',
    counselorInternalNotes: null,
    createdAt: now,
    updatedAt: now,
  };

  const sb = getSupabaseServerClient();
  if (sb) {
    const { error } = await sb.from('support_requests').insert({
      id: record.id,
      student_id: record.studentId,
      session_id: record.sessionId,
      topic_category: record.topicCategory,
      urgency_level: record.urgencyLevel,
      preferred_contact_method: record.preferredContactMethod,
      preferred_time_window: record.preferredTimeWindow,
      student_message: record.studentMessage,
      shared_summary: record.sharedSummary,
      consent_share_contact: record.consentShareContact,
      consent_share_summary: record.consentShareSummary,
      status: record.status,
    });
    if (!error) {
      if (approvedSummary && record.sessionId) {
        await saveEncryptedSummary({
          sessionId: record.sessionId,
          studentId: record.studentId,
          summaryText: approvedSummary,
          studentApprovedForSharing: true,
        });
      }
      return record;
    }
  }

  getMemoryStore().supportRequests.set(record.id, record);
  return record;
}

export async function listStudentSupportRequests(
  studentId: string
): Promise<SupportRequestRecord[]> {
  const sb = getSupabaseServerClient();
  if (sb) {
    const { data, error } = await sb
      .from('support_requests')
      .select('*')
      .eq('student_id', studentId)
      .order('created_at', { ascending: false });

    if (!error && data) {
      return data.map((r) => ({
        id: r.id,
        studentId: r.student_id,
        sessionId: r.session_id,
        counselorId: r.counselor_id,
        topicCategory: r.topic_category,
        urgencyLevel: r.urgency_level,
        preferredContactMethod: r.preferred_contact_method,
        preferredTimeWindow: r.preferred_time_window,
        studentMessage: r.student_message,
        sharedSummary: r.shared_summary,
        consentShareContact: Boolean(r.consent_share_contact),
        consentShareSummary: Boolean(r.consent_share_summary),
        status: r.status,
        counselorInternalNotes: null, // NEVER expose counselor private notes to student
        createdAt: r.created_at,
        updatedAt: r.updated_at,
      }));
    }
  }

  return Array.from(getMemoryStore().supportRequests.values())
    .filter((r) => r.studentId === studentId)
    .map((r) => ({ ...r, counselorInternalNotes: null }))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function listCounselorSupportRequests(): Promise<SupportRequestRecord[]> {
  const sb = getSupabaseServerClient();
  let items: SupportRequestRecord[] = [];

  if (sb) {
    const { data, error } = await sb
      .from('support_requests')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(200);

    if (error) {
      console.error('[MH] listCounselorSupportRequests failed:', error.code, error.message);
      throw new Error(`Failed to load support requests from database (${error.code || 'db_error'}).`);
    }

    items = (data || []).map((r) => ({
      id: r.id,
      studentId: r.student_id,
      sessionId: r.session_id,
      counselorId: r.counselor_id,
      topicCategory: r.topic_category,
      urgencyLevel: r.urgency_level,
      preferredContactMethod: r.preferred_contact_method,
      preferredTimeWindow: r.preferred_time_window,
      studentMessage: r.student_message,
      sharedSummary: r.consent_share_summary ? r.shared_summary : null,
      consentShareContact: Boolean(r.consent_share_contact),
      consentShareSummary: Boolean(r.consent_share_summary),
      status: r.status,
      counselorInternalNotes: r.counselor_internal_notes,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    }));
  } else {
    items = Array.from(getMemoryStore().supportRequests.values()).sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt)
    );
  }

  // Enrich ONLY when consentShareContact is true
  return Promise.all(
    items.map(async (item) => ({
      ...item,
      studentContact: item.consentShareContact
        ? await resolveStudentContactForCounselor(item.studentId)
        : null,
    }))
  );
}

export async function updateSupportRequestByCounselor(
  requestId: string,
  counselorId: string,
  updates: {
    status?: SupportRequestRecord['status'];
    urgencyLevel?: SupportRequestRecord['urgencyLevel'];
    assignToSelf?: boolean;
    counselorInternalNotes?: string;
  }
): Promise<SupportRequestRecord | null> {
  const now = new Date().toISOString();
  const sb = getSupabaseServerClient();

  if (sb) {
    const patch: Record<string, unknown> = { updated_at: now };
    if (updates.status) patch.status = updates.status;
    if (updates.urgencyLevel) patch.urgency_level = updates.urgencyLevel;
    if (updates.assignToSelf) patch.counselor_id = counselorId;
    if (typeof updates.counselorInternalNotes === 'string') {
      patch.counselor_internal_notes = updates.counselorInternalNotes;
    }

    const { data, error } = await sb
      .from('support_requests')
      .update(patch)
      .eq('id', requestId)
      .select('*');

    if (!error && data && data.length > 0) {
      const r = data[0];
      return {
        id: r.id,
        studentId: r.student_id,
        sessionId: r.session_id,
        counselorId: r.counselor_id,
        topicCategory: r.topic_category,
        urgencyLevel: r.urgency_level,
        preferredContactMethod: r.preferred_contact_method,
        preferredTimeWindow: r.preferred_time_window,
        studentMessage: r.student_message,
        sharedSummary: r.consent_share_summary ? r.shared_summary : null,
        consentShareContact: Boolean(r.consent_share_contact),
        consentShareSummary: Boolean(r.consent_share_summary),
        status: r.status,
        counselorInternalNotes: r.counselor_internal_notes,
        createdAt: r.created_at,
        updatedAt: r.updated_at,
      };
    }
  }

  const existing = getMemoryStore().supportRequests.get(requestId);
  if (!existing) return null;
  const updated: SupportRequestRecord = {
    ...existing,
    status: updates.status ?? existing.status,
    urgencyLevel: updates.urgencyLevel ?? existing.urgencyLevel,
    counselorId: updates.assignToSelf ? counselorId : existing.counselorId,
    counselorInternalNotes:
      typeof updates.counselorInternalNotes === 'string'
        ? updates.counselorInternalNotes
        : existing.counselorInternalNotes,
    updatedAt: now,
  };
  getMemoryStore().supportRequests.set(requestId, updated);
  return updated;
}

// ----------------------------------------------------------------------------
// COUNSELORS
// ----------------------------------------------------------------------------
function mapCounselorPublicRow(r: Record<string, unknown>): CounselorPublicProfile {
  return {
    id: String(r.id),
    email: String(r.email),
    fullName: String(r.full_name),
    displayTitle: String(r.display_title || 'University Counselor'),
    specialization: String(r.specialization || 'Student Wellness & Academic Support'),
    role: r.role === 'supervisor' ? 'supervisor' : 'counselor',
    officeLocation: String(
      r.office_location ||
        'Deanship of Student Affairs — Building 10 (Counseling Unit)'
    ),
    languages: Array.isArray(r.languages)
      ? r.languages.filter((l): l is MHLanguage => l === 'ar' || l === 'en')
      : ['ar', 'en'],
    isActive: Boolean(r.is_active),
    createdAt: String(r.created_at || new Date().toISOString()),
  };
}

export async function countCounselors(): Promise<number> {
  const sb = getSupabaseServerClient();
  if (sb) {
    const { count, error } = await sb
      .from('counselors')
      .select('id', { count: 'exact', head: true });
    if (!error && typeof count === 'number') return count;
  }
  return getMemoryStore().counselors.size;
}

export async function findCounselorByEmail(
  email: string
): Promise<CounselorAccountRecord | null> {
  const clean = email.trim().toLowerCase();
  const sb = getSupabaseServerClient();
  if (sb) {
    const { data, error } = await sb
      .from('counselors')
      .select('*')
      .ilike('email', clean)
      .limit(1);
    if (error) {
      console.error('[MH] findCounselorByEmail failed:', error.code, error.message);
      throw new Error(`Counselor lookup failed (${error.code || 'db_error'}).`);
    }
    if (data && data.length > 0) {
      const r = data[0];
      return {
        ...mapCounselorPublicRow(r),
        passwordHash: String(r.password_hash),
      };
    }
    return null;
  }

  for (const c of getMemoryStore().counselors.values()) {
    if (c.email.toLowerCase() === clean) return c;
  }
  return null;
}

export async function findCounselorById(
  id: string
): Promise<CounselorAccountRecord | null> {
  const sb = getSupabaseServerClient();
  if (sb) {
    const { data, error } = await sb
      .from('counselors')
      .select('*')
      .eq('id', id)
      .limit(1);
    if (error) {
      console.error('[MH] findCounselorById failed:', error.code, error.message);
      throw new Error(`Counselor profile lookup failed (${error.code || 'db_error'}).`);
    }
    if (data && data.length > 0) {
      const r = data[0];
      return {
        ...mapCounselorPublicRow(r),
        passwordHash: String(r.password_hash),
      };
    }
    return null;
  }

  return getMemoryStore().counselors.get(id) || null;
}

export async function listAllCounselorsForAdmin(): Promise<CounselorPublicProfile[]> {
  const sb = getSupabaseServerClient();
  if (sb) {
    const { data, error } = await sb
      .from('counselors')
      .select(
        'id, email, full_name, display_title, specialization, role, office_location, languages, is_active, created_at'
      )
      .order('created_at', { ascending: false });
    if (error) {
      console.error('[MH] listAllCounselorsForAdmin failed:', error.code, error.message);
      throw new Error(`Failed to load counselor accounts from database (${error.code || 'db_error'}).`);
    }
    return (data || []).map((r) => mapCounselorPublicRow(r as Record<string, unknown>));
  }

  if (isSupabaseUrlConfigured()) {
    throw new Error(
      'Database service key (SUPABASE_SERVICE_ROLE_KEY) is not configured on the server. Counselor accounts cannot be loaded from Supabase.'
    );
  }

  return Array.from(getMemoryStore().counselors.values())
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map(({ passwordHash: _omit, ...pub }) => {
      void _omit;
      return pub;
    });
}

export async function createCounselorAccount(params: {
  email: string;
  passwordHash: string;
  fullName: string;
  displayTitle: string;
  specialization: string;
  role: 'counselor' | 'supervisor';
  officeLocation?: string;
  isActive?: boolean;
}): Promise<
  | { ok: true; counselor: CounselorPublicProfile }
  | { ok: false; status: number; error: string }
> {
  const cleanEmail = params.email.trim().toLowerCase();
  const sb = getSupabaseServerClient();

  if (!sb && isSupabaseUrlConfigured()) {
    return {
      ok: false,
      status: 503,
      error:
        'Database service key (SUPABASE_SERVICE_ROLE_KEY) is missing on the server, so the counselor account cannot be saved to Supabase.',
    };
  }

  const existing = await findCounselorByEmail(cleanEmail);
  if (existing) {
    return {
      ok: false,
      status: 409,
      error: 'A counselor account with this email already exists.',
    };
  }

  const now = new Date().toISOString();
  const isActive = params.isActive ?? true;
  const record: CounselorAccountRecord = {
    id: crypto.randomUUID(),
    email: cleanEmail,
    passwordHash: params.passwordHash,
    fullName: params.fullName.trim(),
    displayTitle: params.displayTitle.trim() || 'University Counselor',
    specialization: params.specialization.trim() || 'Student Wellness & Academic Support',
    role: params.role === 'supervisor' ? 'supervisor' : 'counselor',
    officeLocation:
      params.officeLocation?.trim() ||
      'Deanship of Student Affairs — Building 10 (Counseling Unit)',
    languages: ['ar', 'en'],
    isActive,
    createdAt: now,
  };

  if (sb) {
    const { data, error } = await sb
      .from('counselors')
      .insert({
        id: record.id,
        email: record.email,
        password_hash: record.passwordHash,
        full_name: record.fullName,
        display_title: record.displayTitle,
        specialization: record.specialization,
        role: record.role,
        office_location: record.officeLocation,
        languages: record.languages,
        is_active: record.isActive,
      })
      .select(
        'id, email, full_name, display_title, specialization, role, office_location, languages, is_active, created_at'
      );

    if (error) {
      console.error('[MH] createCounselorAccount insert failed:', error.code, error.message);
      if (error.code === '23505') {
        return {
          ok: false,
          status: 409,
          error: 'A counselor account with this email already exists.',
        };
      }
      return {
        ok: false,
        status: 500,
        error: `Could not save counselor account to database (${error.code || 'db_error'}).`,
      };
    }

    if (data && data.length > 0) {
      return {
        ok: true,
        counselor: mapCounselorPublicRow(data[0] as Record<string, unknown>),
      };
    }

    const { passwordHash: _omit, ...pub } = record;
    void _omit;
    return { ok: true, counselor: pub };
  }

  getMemoryStore().counselors.set(record.id, record);
  const { passwordHash: _omit, ...pub } = record;
  void _omit;
  return { ok: true, counselor: pub };
}

export async function updateCounselorAccount(
  id: string,
  updates: {
    email?: string;
    fullName?: string;
    displayTitle?: string;
    specialization?: string;
    role?: 'counselor' | 'supervisor';
    officeLocation?: string;
    isActive?: boolean;
    passwordHash?: string;
  }
): Promise<
  | { ok: true; counselor: CounselorPublicProfile }
  | { ok: false; status: number; error: string }
> {
  const existing = await findCounselorById(id);
  if (!existing) {
    return { ok: false, status: 404, error: 'Counselor account not found.' };
  }

  const nextEmail =
    typeof updates.email === 'string' ? updates.email.trim().toLowerCase() : undefined;
  if (nextEmail && nextEmail !== existing.email.toLowerCase()) {
    const conflict = await findCounselorByEmail(nextEmail);
    if (conflict && conflict.id !== id) {
      return {
        ok: false,
        status: 409,
        error: 'Another counselor account already uses this email address.',
      };
    }
  }

  const sb = getSupabaseServerClient();
  if (sb) {
    const patch: Record<string, unknown> = {};
    if (nextEmail) patch.email = nextEmail;
    if (typeof updates.fullName === 'string') patch.full_name = updates.fullName.trim();
    if (typeof updates.displayTitle === 'string') patch.display_title = updates.displayTitle.trim();
    if (typeof updates.specialization === 'string')
      patch.specialization = updates.specialization.trim();
    if (updates.role === 'counselor' || updates.role === 'supervisor') patch.role = updates.role;
    if (typeof updates.officeLocation === 'string')
      patch.office_location = updates.officeLocation.trim();
    if (typeof updates.isActive === 'boolean') patch.is_active = updates.isActive;
    if (typeof updates.passwordHash === 'string' && updates.passwordHash.length > 0) {
      patch.password_hash = updates.passwordHash;
    }

    if (Object.keys(patch).length === 0) {
      const { passwordHash: _omit, ...pub } = existing;
      void _omit;
      return { ok: true, counselor: pub };
    }

    // Never chain .limit(1) after .update().select() (PostgREST v12 PGRST109)
    const { data, error } = await sb
      .from('counselors')
      .update(patch)
      .eq('id', id)
      .select(
        'id, email, full_name, display_title, specialization, role, office_location, languages, is_active, created_at'
      );

    if (error) {
      if (error.code === '23505') {
        return {
          ok: false,
          status: 409,
          error: 'Another counselor account already uses this email address.',
        };
      }
      return {
        ok: false,
        status: 500,
        error: 'Failed to update counselor account.',
      };
    }

    if (!data || data.length === 0) {
      return { ok: false, status: 404, error: 'Counselor account not found.' };
    }

    return {
      ok: true,
      counselor: mapCounselorPublicRow(data[0] as Record<string, unknown>),
    };
  }

  const nextRecord: CounselorAccountRecord = {
    ...existing,
    email: nextEmail ?? existing.email,
    fullName: typeof updates.fullName === 'string' ? updates.fullName.trim() : existing.fullName,
    displayTitle:
      typeof updates.displayTitle === 'string'
        ? updates.displayTitle.trim()
        : existing.displayTitle,
    specialization:
      typeof updates.specialization === 'string'
        ? updates.specialization.trim()
        : existing.specialization,
    role: updates.role ?? existing.role,
    officeLocation:
      typeof updates.officeLocation === 'string'
        ? updates.officeLocation.trim()
        : existing.officeLocation,
    isActive: typeof updates.isActive === 'boolean' ? updates.isActive : existing.isActive,
    passwordHash:
      typeof updates.passwordHash === 'string' && updates.passwordHash.length > 0
        ? updates.passwordHash
        : existing.passwordHash,
  };

  getMemoryStore().counselors.set(id, nextRecord);
  const { passwordHash: _omit, ...pub } = nextRecord;
  void _omit;
  return { ok: true, counselor: pub };
}

export async function deleteCounselorAccount(
  id: string
): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
  const existing = await findCounselorById(id);
  if (!existing) {
    return { ok: false, status: 404, error: 'Counselor account not found.' };
  }

  const sb = getSupabaseServerClient();
  if (sb) {
    const { error } = await sb.from('counselors').delete().eq('id', id);
    if (error) {
      if (error.code === '23503') {
        return {
          ok: false,
          status: 409,
          error:
            'This counselor has linked appointments or care records. Deactivate the account instead of deleting it to preserve care history.',
        };
      }
      return {
        ok: false,
        status: 500,
        error: 'Could not delete counselor account.',
      };
    }
    return { ok: true };
  }

  getMemoryStore().counselors.delete(id);
  return { ok: true };
}

export async function listActiveCounselorsPublic(): Promise<CounselorPublicProfile[]> {
  const sb = getSupabaseServerClient();
  if (sb) {
    const { data, error } = await sb
      .from('counselors')
      .select('id, email, full_name, display_title, specialization, role, office_location, languages, is_active, created_at')
      .eq('is_active', true)
      .order('created_at', { ascending: true });
    if (!error && data) {
      return data.map((r) => mapCounselorPublicRow(r as Record<string, unknown>));
    }
  }

  return Array.from(getMemoryStore().counselors.values())
    .filter((c) => c.isActive)
    .map(({ passwordHash: _omit, ...pub }) => {
      void _omit;
      return pub;
    });
}

// ----------------------------------------------------------------------------
// APPOINTMENTS (Double-booking prevention in Asia/Amman)
// ----------------------------------------------------------------------------
async function resolveCanonicalStudentId(
  rawStudentId: string,
  supportRequestId?: string | null
): Promise<string> {
  const cleaned = rawStudentId.trim();
  const sb = getSupabaseServerClient();

  if (supportRequestId) {
    if (sb) {
      const { data } = await sb
        .from('support_requests')
        .select('student_id')
        .eq('id', supportRequestId)
        .limit(1);
      if (data && data.length > 0 && data[0].student_id) {
        return String(data[0].student_id);
      }
    } else {
      const memReq = getMemoryStore().supportRequests.get(supportRequestId);
      if (memReq?.studentId) return memReq.studentId;
    }
  }

  const primaryToken = cleaned.split(/\s+[-–—]\s+/)[0]?.trim() || cleaned;

  if (sb && primaryToken) {
    const { data: byId } = await sb
      .from('students')
      .select('id')
      .eq('id', primaryToken)
      .limit(1);
    if (byId && byId.length > 0) return String(byId[0].id);

    const { data: byUniv } = await sb
      .from('students')
      .select('id')
      .eq('university_id', primaryToken)
      .limit(1);
    if (byUniv && byUniv.length > 0) return String(byUniv[0].id);
  }

  return primaryToken || cleaned;
}

export async function listAppointments(filter?: {
  studentId?: string;
  counselorId?: string;
}): Promise<AppointmentRecord[]> {
  const sb = getSupabaseServerClient();
  if (sb) {
    if (filter?.studentId) {
      const [directRes, reqRes] = await Promise.all([
        sb
          .from('appointments')
          .select('*')
          .eq('student_id', filter.studentId)
          .order('scheduled_start', { ascending: true }),
        sb.from('support_requests').select('id').eq('student_id', filter.studentId),
      ]);

      const reqIds = !reqRes.error && reqRes.data ? reqRes.data.map((r) => r.id) : [];
      let linkedRows: Record<string, unknown>[] = [];
      if (reqIds.length > 0) {
        const linkedRes = await sb
          .from('appointments')
          .select('*')
          .in('support_request_id', reqIds)
          .order('scheduled_start', { ascending: true });
        if (!linkedRes.error && linkedRes.data) {
          linkedRows = linkedRes.data as Record<string, unknown>[];
        }
      }

      if (!directRes.error && directRes.data) {
        const merged = new Map<string, Record<string, unknown>>();
        for (const r of directRes.data as Record<string, unknown>[]) {
          merged.set(String(r.id), r);
        }
        for (const r of linkedRows) {
          merged.set(String(r.id), r);
        }

        return Array.from(merged.values())
          .filter((r) => !filter.counselorId || r.counselor_id === filter.counselorId)
          .map((r) => ({
            id: String(r.id),
            supportRequestId: (r.support_request_id as string | null) ?? null,
            studentId: String(r.student_id),
            counselorId: String(r.counselor_id),
            scheduledStart: String(r.scheduled_start),
            scheduledEnd: String(r.scheduled_end),
            timezone: String(r.timezone || 'Asia/Amman'),
            modality: r.modality as AppointmentRecord['modality'],
            locationOrLink: String(r.location_or_link),
            status: r.status as AppointmentRecord['status'],
            studentVisibleNotes: (r.student_visible_notes as string | null) ?? null,
            counselorPrivateNotes: null,
            createdAt: String(r.created_at),
            updatedAt: String(r.updated_at),
          }))
          .sort((a, b) => a.scheduledStart.localeCompare(b.scheduledStart));
      }
    } else {
      let query = sb
        .from('appointments')
        .select('*')
        .order('scheduled_start', { ascending: true });
      if (filter?.counselorId) query = query.eq('counselor_id', filter.counselorId);

      const { data, error } = await query;
      if (error) {
        console.error('[MH] listAppointments failed:', error.code, error.message);
        throw new Error(`Failed to load appointments from database (${error.code || 'db_error'}).`);
      }
      return (data || []).map((r) => ({
        id: r.id,
        supportRequestId: r.support_request_id,
        studentId: r.student_id,
        counselorId: r.counselor_id,
        scheduledStart: r.scheduled_start,
        scheduledEnd: r.scheduled_end,
        timezone: r.timezone || 'Asia/Amman',
        modality: r.modality,
        locationOrLink: r.location_or_link,
        status: r.status,
        studentVisibleNotes: r.student_visible_notes,
        counselorPrivateNotes: r.counselor_private_notes,
        createdAt: r.created_at,
        updatedAt: r.updated_at,
      }));
    }
  }

  const studentRequestIds = filter?.studentId
    ? new Set(
        Array.from(getMemoryStore().supportRequests.values())
          .filter((r) => r.studentId === filter.studentId)
          .map((r) => r.id)
      )
    : null;

  return Array.from(getMemoryStore().appointments.values())
    .filter((a) => {
      if (filter?.studentId) {
        const directMatch = a.studentId === filter.studentId;
        const linkedMatch = Boolean(a.supportRequestId && studentRequestIds?.has(a.supportRequestId));
        if (!directMatch && !linkedMatch) return false;
      }
      if (filter?.counselorId && a.counselorId !== filter.counselorId) return false;
      return true;
    })
    .map((a) => (filter?.studentId ? { ...a, counselorPrivateNotes: null } : a))
    .sort((a, b) => a.scheduledStart.localeCompare(b.scheduledStart));
}

export async function hasCounselorOverlap(
  counselorId: string,
  startIso: string,
  endIso: string,
  excludeAppointmentId?: string
): Promise<boolean> {
  const existing = await listAppointments({ counselorId });
  const newStart = new Date(startIso).getTime();
  const newEnd = new Date(endIso).getTime();

  return existing.some((appt) => {
    if (excludeAppointmentId && appt.id === excludeAppointmentId) return false;
    if (appt.status === 'cancelled' || appt.status === 'no_show' || appt.status === 'completed') {
      return false;
    }
    const aStart = new Date(appt.scheduledStart).getTime();
    const aEnd = new Date(appt.scheduledEnd).getTime();
    return newStart < aEnd && newEnd > aStart;
  });
}

export async function createAppointment(params: {
  supportRequestId?: string | null;
  studentId: string;
  counselorId: string;
  scheduledStart: string;
  scheduledEnd: string;
  timezone: string;
  modality: AppointmentRecord['modality'];
  locationOrLink: string;
  studentVisibleNotes?: string | null;
  counselorPrivateNotes?: string | null;
}): Promise<AppointmentRecord> {
  const now = new Date().toISOString();
  const canonicalStudentId = await resolveCanonicalStudentId(
    params.studentId,
    params.supportRequestId
  );
  const record: AppointmentRecord = {
    id: crypto.randomUUID(),
    supportRequestId: params.supportRequestId ?? null,
    studentId: canonicalStudentId,
    counselorId: params.counselorId,
    scheduledStart: params.scheduledStart,
    scheduledEnd: params.scheduledEnd,
    timezone: params.timezone || 'Asia/Amman',
    modality: params.modality,
    locationOrLink: params.locationOrLink,
    status: 'scheduled',
    studentVisibleNotes: params.studentVisibleNotes ?? null,
    counselorPrivateNotes: params.counselorPrivateNotes ?? null,
    createdAt: now,
    updatedAt: now,
  };

  const sb = getSupabaseServerClient();
  if (sb) {
    const { error } = await sb.from('appointments').insert({
      id: record.id,
      support_request_id: record.supportRequestId,
      student_id: record.studentId,
      counselor_id: record.counselorId,
      scheduled_start: record.scheduledStart,
      scheduled_end: record.scheduledEnd,
      timezone: record.timezone,
      modality: record.modality,
      location_or_link: record.locationOrLink,
      status: record.status,
      student_visible_notes: record.studentVisibleNotes,
      counselor_private_notes: record.counselorPrivateNotes,
    });
    if (!error) {
      if (record.supportRequestId) {
        await updateSupportRequestByCounselor(record.supportRequestId, record.counselorId, {
          status: 'scheduled',
          assignToSelf: true,
        });
      }
      return record;
    }
  }

  getMemoryStore().appointments.set(record.id, record);
  if (record.supportRequestId) {
    await updateSupportRequestByCounselor(record.supportRequestId, record.counselorId, {
      status: 'scheduled',
      assignToSelf: true,
    });
  }
  return record;
}

export async function updateAppointment(
  appointmentId: string,
  updates: Partial<
    Pick<
      AppointmentRecord,
      'status' | 'scheduledStart' | 'scheduledEnd' | 'locationOrLink' | 'studentVisibleNotes' | 'counselorPrivateNotes'
    >
  >
): Promise<AppointmentRecord | null> {
  const now = new Date().toISOString();
  const sb = getSupabaseServerClient();
  if (sb) {
    const patch: Record<string, unknown> = { updated_at: now };
    if (updates.status) patch.status = updates.status;
    if (updates.scheduledStart) patch.scheduled_start = updates.scheduledStart;
    if (updates.scheduledEnd) patch.scheduled_end = updates.scheduledEnd;
    if (updates.locationOrLink) patch.location_or_link = updates.locationOrLink;
    if (updates.studentVisibleNotes !== undefined) {
      patch.student_visible_notes = updates.studentVisibleNotes;
    }
    if (updates.counselorPrivateNotes !== undefined) {
      patch.counselor_private_notes = updates.counselorPrivateNotes;
    }

    const { data, error } = await sb
      .from('appointments')
      .update(patch)
      .eq('id', appointmentId)
      .select('*');
    if (!error && data && data.length > 0) {
      const r = data[0];
      return {
        id: r.id,
        supportRequestId: r.support_request_id,
        studentId: r.student_id,
        counselorId: r.counselor_id,
        scheduledStart: r.scheduled_start,
        scheduledEnd: r.scheduled_end,
        timezone: r.timezone,
        modality: r.modality,
        locationOrLink: r.location_or_link,
        status: r.status,
        studentVisibleNotes: r.student_visible_notes,
        counselorPrivateNotes: r.counselor_private_notes,
        createdAt: r.created_at,
        updatedAt: r.updated_at,
      };
    }
  }

  const existing = getMemoryStore().appointments.get(appointmentId);
  if (!existing) return null;
  const updated: AppointmentRecord = { ...existing, ...updates, updatedAt: now };
  getMemoryStore().appointments.set(appointmentId, updated);
  return updated;
}

// ----------------------------------------------------------------------------
// FOLLOW-UPS
// ----------------------------------------------------------------------------
export async function listFollowUps(): Promise<FollowUpRecord[]> {
  const sb = getSupabaseServerClient();
  if (sb) {
    const { data, error } = await sb
      .from('follow_up_records')
      .select('*')
      .order('follow_up_date', { ascending: true })
      .limit(100);
    if (error) {
      console.error('[MH] listFollowUps failed:', error.code, error.message);
      throw new Error(`Failed to load follow-up records from database (${error.code || 'db_error'}).`);
    }
    return (data || []).map((r) => ({
      id: r.id,
      supportRequestId: r.support_request_id,
      safetyEventId: r.safety_event_id,
      studentId: r.student_id,
      counselorId: r.counselor_id,
      followUpDate: r.follow_up_date,
      status: r.status,
      outcomeSummary: r.outcome_summary,
      nextAction: r.next_action,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    }));
  }

  return Array.from(getMemoryStore().followUps.values()).sort((a, b) =>
    a.followUpDate.localeCompare(b.followUpDate)
  );
}

export async function createFollowUp(params: {
  supportRequestId?: string | null;
  safetyEventId?: string | null;
  studentId: string;
  counselorId: string;
  followUpDate: string;
  status: FollowUpRecord['status'];
  outcomeSummary: string;
  nextAction?: string | null;
}): Promise<FollowUpRecord> {
  const now = new Date().toISOString();
  const record: FollowUpRecord = {
    id: crypto.randomUUID(),
    supportRequestId: params.supportRequestId ?? null,
    safetyEventId: params.safetyEventId ?? null,
    studentId: params.studentId,
    counselorId: params.counselorId,
    followUpDate: params.followUpDate,
    status: params.status,
    outcomeSummary: params.outcomeSummary,
    nextAction: params.nextAction ?? null,
    createdAt: now,
    updatedAt: now,
  };

  const sb = getSupabaseServerClient();
  if (sb) {
    const { error } = await sb.from('follow_up_records').insert({
      id: record.id,
      support_request_id: record.supportRequestId,
      safety_event_id: record.safetyEventId,
      student_id: record.studentId,
      counselor_id: record.counselorId,
      follow_up_date: record.followUpDate,
      status: record.status,
      outcome_summary: record.outcomeSummary,
      next_action: record.nextAction,
    });
    if (!error) return record;
  }

  getMemoryStore().followUps.set(record.id, record);
  return record;
}

// ----------------------------------------------------------------------------
// WELLNESS RESOURCES
// ----------------------------------------------------------------------------
export async function listResources(includeUnpublished = false): Promise<WellnessResource[]> {
  const sb = getSupabaseServerClient();
  if (sb) {
    let query = sb
      .from('mental_health_resources')
      .select('*')
      .order('created_at', { ascending: false });
    if (!includeUnpublished) query = query.eq('is_published', true);

    const { data, error } = await query;
    if (!error && data && data.length > 0) {
      return data.map((r) => ({
        id: r.id,
        slug: r.slug,
        category: r.category,
        titleAr: r.title_ar,
        titleEn: r.title_en,
        summaryAr: r.summary_ar,
        summaryEn: r.summary_en,
        contentAr: r.content_ar,
        contentEn: r.content_en,
        readingMinutes: r.reading_minutes ?? 3,
        reviewStatus: r.review_status,
        isPublished: Boolean(r.is_published),
        createdAt: r.created_at,
        updatedAt: r.updated_at,
      }));
    }
  }

  return Array.from(getMemoryStore().resources.values()).filter((r) =>
    includeUnpublished ? true : r.isPublished
  );
}

export async function createResource(
  counselorId: string,
  input: Omit<WellnessResource, 'id' | 'createdAt' | 'updatedAt'>
): Promise<WellnessResource> {
  const now = new Date().toISOString();
  const record: WellnessResource = {
    ...input,
    id: crypto.randomUUID(),
    createdAt: now,
    updatedAt: now,
  };

  const sb = getSupabaseServerClient();
  if (sb) {
    const { error } = await sb.from('mental_health_resources').insert({
      id: record.id,
      slug: record.slug,
      category: record.category,
      title_ar: record.titleAr,
      title_en: record.titleEn,
      summary_ar: record.summaryAr,
      summary_en: record.summaryEn,
      content_ar: record.contentAr,
      content_en: record.contentEn,
      reading_minutes: record.readingMinutes,
      review_status: record.reviewStatus,
      is_published: record.isPublished,
      created_by_counselor_id: counselorId,
    });
    if (!error) return record;
  }

  getMemoryStore().resources.set(record.id, record);
  return record;
}

export async function updateResource(
  resourceId: string,
  updates: Partial<Omit<WellnessResource, 'id' | 'slug' | 'createdAt' | 'updatedAt'>>
): Promise<WellnessResource | null> {
  const now = new Date().toISOString();
  const sb = getSupabaseServerClient();
  if (sb) {
    const patch: Record<string, unknown> = { updated_at: now };
    if (updates.category) patch.category = updates.category;
    if (updates.titleAr) patch.title_ar = updates.titleAr;
    if (updates.titleEn) patch.title_en = updates.titleEn;
    if (updates.summaryAr) patch.summary_ar = updates.summaryAr;
    if (updates.summaryEn) patch.summary_en = updates.summaryEn;
    if (updates.contentAr) patch.content_ar = updates.contentAr;
    if (updates.contentEn) patch.content_en = updates.contentEn;
    if (updates.readingMinutes !== undefined) patch.reading_minutes = updates.readingMinutes;
    if (updates.reviewStatus) patch.review_status = updates.reviewStatus;
    if (updates.isPublished !== undefined) patch.is_published = updates.isPublished;

    const { data, error } = await sb
      .from('mental_health_resources')
      .update(patch)
      .eq('id', resourceId)
      .select('*');

    if (!error && data && data.length > 0) {
      const r = data[0];
      return {
        id: r.id,
        slug: r.slug,
        category: r.category,
        titleAr: r.title_ar,
        titleEn: r.title_en,
        summaryAr: r.summary_ar,
        summaryEn: r.summary_en,
        contentAr: r.content_ar,
        contentEn: r.content_en,
        readingMinutes: r.reading_minutes ?? 3,
        reviewStatus: r.review_status,
        isPublished: Boolean(r.is_published),
        createdAt: r.created_at,
        updatedAt: r.updated_at,
      };
    }
  }

  const existing = getMemoryStore().resources.get(resourceId);
  if (!existing) return null;
  const updated: WellnessResource = { ...existing, ...updates, updatedAt: now };
  getMemoryStore().resources.set(resourceId, updated);
  return updated;
}
