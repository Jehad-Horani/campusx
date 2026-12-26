-- =============================================================================
-- CampusX ASU — Migration 003: Secure Student Password Reset Tokens
-- Run this in your Supabase SQL Editor alongside existing CampusX tables.
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.student_password_resets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id text NOT NULL,
  email text NOT NULL,
  token_hash text NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  used_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_student_password_resets_token_hash
  ON public.student_password_resets (token_hash);

CREATE INDEX IF NOT EXISTS idx_student_password_resets_email_created
  ON public.student_password_resets (email, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_student_password_resets_expires_at
  ON public.student_password_resets (expires_at);

-- Strict Fail-Closed Row-Level Security:
-- Browser anon/authenticated keys can NEVER read or mutate password reset tokens.
-- Only Next.js server routes using SUPABASE_SERVICE_ROLE_KEY may access this table.
ALTER TABLE public.student_password_resets ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Deny all anon access to student_password_resets" ON public.student_password_resets;
CREATE POLICY "Deny all anon access to student_password_resets"
  ON public.student_password_resets
  FOR ALL
  TO anon, authenticated
  USING (false)
  WITH CHECK (false);
