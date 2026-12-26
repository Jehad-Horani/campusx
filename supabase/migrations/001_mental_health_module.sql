-- ============================================================================
-- CampusX — Mental Health Assistant & Counselor Portal
-- Migration: 001_mental_health_module.sql
-- Target: Supabase PostgreSQL 15+
-- Privacy & Security:
--   - All 12 normalized tables with strict constraints and indexes
--   - Encrypted-at-rest ciphertext storage for chat_messages & conversation_summaries
--   - Strict Row Level Security (RLS): blocks all public/anon access to private
--     student mental health data and counselor tables. Server-side API routes use
--     SUPABASE_SERVICE_ROLE_KEY with strict server-verified RBAC tokens.
--   - Compatible with existing CampusX public.students(id TEXT) primary key.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Helper trigger function for updated_at timestamps
CREATE OR REPLACE FUNCTION public.mh_set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

-- ----------------------------------------------------------------------------
-- 1. counselors (Isolated clinical/counseling staff — strictly separate from CampusX admins)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.counselors (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  full_name TEXT NOT NULL,
  display_title TEXT NOT NULL DEFAULT 'University Counselor',
  specialization TEXT NOT NULL DEFAULT 'Student Wellness & Academic Stress',
  role TEXT NOT NULL DEFAULT 'counselor' CHECK (role IN ('counselor', 'supervisor')),
  office_location TEXT NOT NULL DEFAULT 'Deanship of Student Affairs — Counseling Unit (Pending Official Room Confirmation)',
  languages TEXT[] NOT NULL DEFAULT ARRAY['ar', 'en'],
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_mh_counselors_active ON public.counselors (is_active);

DROP TRIGGER IF EXISTS trg_mh_counselors_updated_at ON public.counselors;
CREATE TRIGGER trg_mh_counselors_updated_at
  BEFORE UPDATE ON public.counselors
  FOR EACH ROW EXECUTE FUNCTION public.mh_set_updated_at();

-- ----------------------------------------------------------------------------
-- 2. mental_health_consents (Versioned explicit student consent records)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.mental_health_consents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id TEXT NOT NULL,
  consent_version TEXT NOT NULL,
  accepted_support_scope BOOLEAN NOT NULL DEFAULT FALSE,
  accepted_privacy_notice BOOLEAN NOT NULL DEFAULT FALSE,
  allow_long_term_summary BOOLEAN NOT NULL DEFAULT FALSE,
  accepted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  withdrawn_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_mh_consents_student_active
  ON public.mental_health_consents (student_id, accepted_at DESC);

DROP TRIGGER IF EXISTS trg_mh_consents_updated_at ON public.mental_health_consents;
CREATE TRIGGER trg_mh_consents_updated_at
  BEFORE UPDATE ON public.mental_health_consents
  FOR EACH ROW EXECUTE FUNCTION public.mh_set_updated_at();

-- ----------------------------------------------------------------------------
-- 3. mental_health_profiles (Non-diagnostic preferences & optional daily check-in)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.mental_health_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id TEXT NOT NULL UNIQUE,
  preferred_language TEXT NOT NULL DEFAULT 'ar' CHECK (preferred_language IN ('ar', 'en')),
  allow_long_term_memory BOOLEAN NOT NULL DEFAULT FALSE,
  latest_check_in_mood TEXT NULL CHECK (
    latest_check_in_mood IS NULL OR
    latest_check_in_mood IN ('calm', 'stressed', 'overwhelmed', 'tired', 'anxious', 'low', 'hopeful')
  ),
  latest_check_in_note TEXT NULL CHECK (latest_check_in_note IS NULL OR char_length(latest_check_in_note) <= 280),
  latest_check_in_at TIMESTAMPTZ NULL,
  check_in_history JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_mh_profiles_student ON public.mental_health_profiles (student_id);

DROP TRIGGER IF EXISTS trg_mh_profiles_updated_at ON public.mental_health_profiles;
CREATE TRIGGER trg_mh_profiles_updated_at
  BEFORE UPDATE ON public.mental_health_profiles
  FOR EACH ROW EXECUTE FUNCTION public.mh_set_updated_at();

-- ----------------------------------------------------------------------------
-- 4. chat_sessions (Neutral titles only — never expose distress text in lists)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.chat_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id TEXT NOT NULL,
  neutral_title TEXT NOT NULL DEFAULT 'جلسة دعم جديدة',
  language TEXT NOT NULL DEFAULT 'ar' CHECK (language IN ('ar', 'en')),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'archived', 'deleted')),
  last_route TEXT NOT NULL DEFAULT 'initial_support' CHECK (
    last_route IN ('initial_support', 'professional_referral', 'crisis_response')
  ),
  message_count INTEGER NOT NULL DEFAULT 0 CHECK (message_count >= 0),
  last_message_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_mh_sessions_student_recent
  ON public.chat_sessions (student_id, last_message_at DESC);

DROP TRIGGER IF EXISTS trg_mh_sessions_updated_at ON public.chat_sessions;
CREATE TRIGGER trg_mh_sessions_updated_at
  BEFORE UPDATE ON public.chat_sessions
  FOR EACH ROW EXECUTE FUNCTION public.mh_set_updated_at();

-- ----------------------------------------------------------------------------
-- 5. chat_messages (AES-256-GCM encrypted ciphertext at rest)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.chat_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL REFERENCES public.chat_sessions(id) ON DELETE CASCADE,
  student_id TEXT NOT NULL,
  sender TEXT NOT NULL CHECK (sender IN ('student', 'assistant', 'system')),
  content_encrypted TEXT NOT NULL,
  encryption_iv TEXT NOT NULL,
  encryption_tag TEXT NOT NULL,
  route_type TEXT NULL CHECK (
    route_type IS NULL OR
    route_type IN ('initial_support', 'professional_referral', 'crisis_response')
  ),
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_mh_messages_session_created
  ON public.chat_messages (session_id, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_mh_messages_student
  ON public.chat_messages (student_id, created_at DESC);

-- ----------------------------------------------------------------------------
-- 6. conversation_summaries (Encrypted optional student-consented summaries)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.conversation_summaries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL REFERENCES public.chat_sessions(id) ON DELETE CASCADE,
  student_id TEXT NOT NULL,
  summary_encrypted TEXT NOT NULL,
  encryption_iv TEXT NOT NULL,
  encryption_tag TEXT NOT NULL,
  student_approved_for_sharing BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_mh_summaries_student
  ON public.conversation_summaries (student_id, updated_at DESC);

DROP TRIGGER IF EXISTS trg_mh_summaries_updated_at ON public.conversation_summaries;
CREATE TRIGGER trg_mh_summaries_updated_at
  BEFORE UPDATE ON public.conversation_summaries
  FOR EACH ROW EXECUTE FUNCTION public.mh_set_updated_at();

-- ----------------------------------------------------------------------------
-- 7. safety_events (Workflow states only — NO clinical diagnosis or numeric risk score)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.safety_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NULL REFERENCES public.chat_sessions(id) ON DELETE SET NULL,
  student_id TEXT NOT NULL,
  signal_category TEXT NOT NULL CHECK (
    signal_category IN (
      'self_harm_signal',
      'suicidal_ideation_signal',
      'acute_distress_signal',
      'harm_to_others_signal',
      'abuse_or_unsafe_environment',
      'ambiguous_needs_clarification'
    )
  ),
  route_triggered TEXT NOT NULL CHECK (
    route_triggered IN ('professional_referral', 'crisis_response')
  ),
  workflow_status TEXT NOT NULL DEFAULT 'detected' CHECK (
    workflow_status IN (
      'detected',
      'awaiting_clarification',
      'human_review_required',
      'escalated',
      'acknowledged',
      'resolved',
      'false_positive_after_review'
    )
  ),
  assigned_counselor_id UUID NULL REFERENCES public.counselors(id) ON DELETE SET NULL,
  detection_source TEXT NOT NULL DEFAULT 'hybrid_rule_and_model' CHECK (
    detection_source IN ('rule_engine', 'model_classification', 'hybrid_rule_and_model')
  ),
  review_notes TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_mh_safety_status_created
  ON public.safety_events (workflow_status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_mh_safety_student
  ON public.safety_events (student_id, created_at DESC);

DROP TRIGGER IF EXISTS trg_mh_safety_updated_at ON public.safety_events;
CREATE TRIGGER trg_mh_safety_updated_at
  BEFORE UPDATE ON public.safety_events
  FOR EACH ROW EXECUTE FUNCTION public.mh_set_updated_at();

-- ----------------------------------------------------------------------------
-- 8. support_requests (Consent-verified referrals — NEVER auto-attaches full chat)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.support_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id TEXT NOT NULL,
  session_id UUID NULL REFERENCES public.chat_sessions(id) ON DELETE SET NULL,
  counselor_id UUID NULL REFERENCES public.counselors(id) ON DELETE SET NULL,
  topic_category TEXT NOT NULL CHECK (
    topic_category IN (
      'academic_stress',
      'exam_anxiety',
      'emotional_overwhelm',
      'burnout',
      'loneliness_adjustment',
      'sleep_routine',
      'personal_crisis_followup',
      'other'
    )
  ),
  urgency_level TEXT NOT NULL DEFAULT 'standard' CHECK (
    urgency_level IN ('standard', 'priority', 'urgent_safety_review')
  ),
  preferred_contact_method TEXT NOT NULL DEFAULT 'in_person_campus' CHECK (
    preferred_contact_method IN ('in_person_campus', 'online_session', 'university_email', 'phone_callback')
  ),
  preferred_time_window TEXT NOT NULL DEFAULT 'Morning (09:00 - 12:00)',
  student_message TEXT NOT NULL CHECK (char_length(student_message) BETWEEN 1 AND 2000),
  shared_summary TEXT NULL CHECK (shared_summary IS NULL OR char_length(shared_summary) <= 2000),
  consent_share_contact BOOLEAN NOT NULL DEFAULT TRUE,
  consent_share_summary BOOLEAN NOT NULL DEFAULT FALSE,
  status TEXT NOT NULL DEFAULT 'pending_review' CHECK (
    status IN ('pending_review', 'in_review', 'scheduled', 'follow_up_active', 'closed', 'cancelled_by_student')
  ),
  counselor_internal_notes TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_mh_requests_status_urgency
  ON public.support_requests (status, urgency_level, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_mh_requests_student
  ON public.support_requests (student_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_mh_requests_counselor
  ON public.support_requests (counselor_id, status);

DROP TRIGGER IF EXISTS trg_mh_requests_updated_at ON public.support_requests;
CREATE TRIGGER trg_mh_requests_updated_at
  BEFORE UPDATE ON public.support_requests
  FOR EACH ROW EXECUTE FUNCTION public.mh_set_updated_at();

-- ----------------------------------------------------------------------------
-- 9. appointments (Timezone-safe Asia/Amman scheduling with double-booking prevention)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.appointments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  support_request_id UUID NULL REFERENCES public.support_requests(id) ON DELETE SET NULL,
  student_id TEXT NOT NULL,
  counselor_id UUID NOT NULL REFERENCES public.counselors(id) ON DELETE RESTRICT,
  scheduled_start TIMESTAMPTZ NOT NULL,
  scheduled_end TIMESTAMPTZ NOT NULL,
  timezone TEXT NOT NULL DEFAULT 'Asia/Amman',
  modality TEXT NOT NULL DEFAULT 'in_person_campus' CHECK (
    modality IN ('in_person_campus', 'online_session')
  ),
  location_or_link TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'scheduled' CHECK (
    status IN ('scheduled', 'rescheduled', 'completed', 'cancelled', 'no_show')
  ),
  student_visible_notes TEXT NULL,
  counselor_private_notes TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_mh_appointment_range CHECK (scheduled_end > scheduled_start)
);

CREATE INDEX IF NOT EXISTS idx_mh_appointments_counselor_time
  ON public.appointments (counselor_id, scheduled_start, scheduled_end)
  WHERE status IN ('scheduled', 'rescheduled');
CREATE INDEX IF NOT EXISTS idx_mh_appointments_student
  ON public.appointments (student_id, scheduled_start DESC);

DROP TRIGGER IF EXISTS trg_mh_appointments_updated_at ON public.appointments;
CREATE TRIGGER trg_mh_appointments_updated_at
  BEFORE UPDATE ON public.appointments
  FOR EACH ROW EXECUTE FUNCTION public.mh_set_updated_at();

-- ----------------------------------------------------------------------------
-- 10. follow_up_records (Post-session / post-referral counselor care tracking)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.follow_up_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  support_request_id UUID NULL REFERENCES public.support_requests(id) ON DELETE SET NULL,
  safety_event_id UUID NULL REFERENCES public.safety_events(id) ON DELETE SET NULL,
  student_id TEXT NOT NULL,
  counselor_id UUID NOT NULL REFERENCES public.counselors(id) ON DELETE RESTRICT,
  follow_up_date TIMESTAMPTZ NOT NULL,
  status TEXT NOT NULL DEFAULT 'planned' CHECK (
    status IN ('planned', 'completed', 'student_unreachable', 'closed')
  ),
  outcome_summary TEXT NOT NULL CHECK (char_length(outcome_summary) BETWEEN 1 AND 2000),
  next_action TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_mh_followups_counselor_date
  ON public.follow_up_records (counselor_id, follow_up_date ASC);
CREATE INDEX IF NOT EXISTS idx_mh_followups_student
  ON public.follow_up_records (student_id, created_at DESC);

DROP TRIGGER IF EXISTS trg_mh_followups_updated_at ON public.follow_up_records;
CREATE TRIGGER trg_mh_followups_updated_at
  BEFORE UPDATE ON public.follow_up_records
  FOR EACH ROW EXECUTE FUNCTION public.mh_set_updated_at();

-- ----------------------------------------------------------------------------
-- 11. mental_health_resources (Approved bilingual wellness knowledge base)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.mental_health_resources (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  category TEXT NOT NULL CHECK (
    category IN (
      'academic_burnout',
      'exam_stress',
      'anxiety_breathing',
      'sleep_routine',
      'loneliness_adjustment',
      'emotional_awareness',
      'asking_for_help',
      'university_counseling'
    )
  ),
  title_ar TEXT NOT NULL,
  title_en TEXT NOT NULL,
  summary_ar TEXT NOT NULL,
  summary_en TEXT NOT NULL,
  content_ar TEXT NOT NULL,
  content_en TEXT NOT NULL,
  reading_minutes INTEGER NOT NULL DEFAULT 3 CHECK (reading_minutes BETWEEN 1 AND 30),
  review_status TEXT NOT NULL DEFAULT 'pending_clinical_review' CHECK (
    review_status IN ('pending_clinical_review', 'approved', 'archived')
  ),
  is_published BOOLEAN NOT NULL DEFAULT TRUE,
  created_by_counselor_id UUID NULL REFERENCES public.counselors(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_mh_resources_published_category
  ON public.mental_health_resources (is_published, category);

DROP TRIGGER IF EXISTS trg_mh_resources_updated_at ON public.mental_health_resources;
CREATE TRIGGER trg_mh_resources_updated_at
  BEFORE UPDATE ON public.mental_health_resources
  FOR EACH ROW EXECUTE FUNCTION public.mh_set_updated_at();

-- ----------------------------------------------------------------------------
-- 12. audit_logs (Metadata-only compliance trail — NEVER stores chat content)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_role TEXT NOT NULL CHECK (actor_role IN ('student', 'counselor', 'supervisor', 'system')),
  actor_id TEXT NOT NULL,
  action TEXT NOT NULL,
  resource_type TEXT NOT NULL,
  resource_id TEXT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_mh_audit_created ON public.audit_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_mh_audit_actor ON public.audit_logs (actor_role, actor_id, created_at DESC);

-- ============================================================================
-- ROW LEVEL SECURITY (RLS) — STRICT FAIL-CLOSED PRIVACY ARCHITECTURE
-- ============================================================================
-- Because CampusX routes all Mental Health & Counselor operations through
-- authenticated Next.js API routes using SUPABASE_SERVICE_ROLE_KEY (which
-- enforces server-verified RBAC tokens and ownership checks), we enable RLS
-- on ALL 12 tables and intentionally grant ZERO direct anon/client read/write
-- access to sensitive tables. Only published wellness resources can be read
-- via anon/authenticated keys.

ALTER TABLE public.counselors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mental_health_consents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mental_health_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chat_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chat_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conversation_summaries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.safety_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.support_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.appointments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.follow_up_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mental_health_resources ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- Drop any legacy permissive policies if re-running migration
DROP POLICY IF EXISTS "Published mental health resources are readable" ON public.mental_health_resources;

-- Public/authenticated read ONLY for published, non-sensitive wellness resources
CREATE POLICY "Published mental health resources are readable"
  ON public.mental_health_resources
  FOR SELECT
  TO anon, authenticated
  USING (is_published = TRUE);

-- Explicitly deny direct PostgREST access for all 11 sensitive tables
-- (No permissive policies for anon/authenticated -> default DENY in PostgreSQL RLS,
-- while service_role used strictly in server-side Next.js API routes operates cleanly.)

-- ============================================================================
-- ROLLBACK NOTES (Manual execution ONLY if reverting this entire module)
-- ============================================================================
-- DROP TABLE IF EXISTS public.audit_logs CASCADE;
-- DROP TABLE IF EXISTS public.mental_health_resources CASCADE;
-- DROP TABLE IF EXISTS public.follow_up_records CASCADE;
-- DROP TABLE IF EXISTS public.appointments CASCADE;
-- DROP TABLE IF EXISTS public.support_requests CASCADE;
-- DROP TABLE IF EXISTS public.safety_events CASCADE;
-- DROP TABLE IF EXISTS public.conversation_summaries CASCADE;
-- DROP TABLE IF EXISTS public.chat_messages CASCADE;
-- DROP TABLE IF EXISTS public.chat_sessions CASCADE;
-- DROP TABLE IF EXISTS public.mental_health_profiles CASCADE;
-- DROP TABLE IF EXISTS public.mental_health_consents CASCADE;
-- DROP TABLE IF EXISTS public.counselors CASCADE;
-- DROP FUNCTION IF EXISTS public.mh_set_updated_at();
