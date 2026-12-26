import { z } from 'zod';

export const CURRENT_CONSENT_VERSION = '2026-04-v1';

export const studentSessionAuthSchema = z.object({
  studentId: z.string().trim().min(3).max(120),
  universityId: z.string().trim().min(2).max(60),
  email: z.string().trim().email().max(180),
  fullName: z.string().trim().min(1).max(160).optional(),
  faculty: z.string().trim().max(160).optional(),
  phoneNumber: z.string().trim().max(40).optional(),
  existingConsentToken: z.string().trim().max(2500).optional(),
});

export const consentSubmitSchema = z.object({
  acceptedSupportScope: z.literal(true),
  acceptedPrivacyNotice: z.literal(true),
  allowLongTermSummary: z.boolean().default(false),
  preferredLanguage: z.enum(['ar', 'en']).default('ar'),
});

export const checkInSubmitSchema = z.object({
  mood: z.enum(['calm', 'stressed', 'overwhelmed', 'tired', 'anxious', 'low', 'hopeful']),
  note: z.string().trim().max(280).optional(),
  preferredLanguage: z.enum(['ar', 'en']).optional(),
});

export const createSessionSchema = z.object({
  language: z.enum(['ar', 'en']).default('ar'),
  neutralTitle: z.string().trim().min(1).max(80).optional(),
});

export const updateSessionSchema = z.object({
  neutralTitle: z.string().trim().min(1).max(80),
});

export const chatMessageInputSchema = z.object({
  sessionId: z.string().uuid().nullable().optional(),
  message: z.string().trim().min(1, 'Message cannot be empty').max(3000, 'Message is too long'),
  preferredLanguage: z.enum(['ar', 'en']).default('ar'),
  stream: z.boolean().optional(),
  recentTurns: z
    .array(
      z.object({
        sender: z.enum(['student', 'assistant']),
        content: z.string().trim().min(1).max(3000),
      })
    )
    .max(8)
    .optional(),
});

export const supportRequestCreateSchema = z.object({
  sessionId: z.string().uuid().nullable().optional(),
  topicCategory: z.enum([
    'academic_stress',
    'exam_anxiety',
    'emotional_overwhelm',
    'burnout',
    'loneliness_adjustment',
    'sleep_routine',
    'personal_crisis_followup',
    'other',
  ]),
  urgencyLevel: z.enum(['standard', 'priority', 'urgent_safety_review']).default('standard'),
  preferredContactMethod: z.enum([
    'in_person_campus',
    'online_session',
    'university_email',
    'phone_callback',
  ]),
  preferredTimeWindow: z.string().trim().min(2).max(120),
  studentMessage: z.string().trim().min(5).max(2000),
  sharedSummary: z.string().trim().max(2000).nullable().optional(),
  consentShareContact: z.literal(true),
  consentShareSummary: z.boolean().default(false),
});

export const counselorAuthSchema = z.discriminatedUnion('mode', [
  z.object({
    mode: z.literal('login'),
    email: z.string().trim().email().max(180),
    password: z.string().min(8).max(128),
  }),
  z.object({
    mode: z.literal('register_first'),
    email: z.string().trim().email().max(180),
    password: z.string().min(10).max(128),
    fullName: z.string().trim().min(2).max(140),
    displayTitle: z.string().trim().min(2).max(120).default('University Counselor'),
    specialization: z.string().trim().min(2).max(180).default('Student Wellness & Academic Support'),
    officeLocation: z.string().trim().min(2).max(200).optional(),
    setupCode: z.string().trim().max(128).optional(),
  }),
]);

export const counselorUpdateRequestSchema = z.object({
  status: z
    .enum(['pending_review', 'in_review', 'scheduled', 'follow_up_active', 'closed'])
    .optional(),
  urgencyLevel: z.enum(['standard', 'priority', 'urgent_safety_review']).optional(),
  assignToSelf: z.boolean().optional(),
  counselorInternalNotes: z.string().trim().max(3000).optional(),
});

export const createAppointmentSchema = z.object({
  supportRequestId: z.string().uuid().nullable().optional(),
  studentId: z.string().trim().min(3).max(120),
  scheduledStart: z.string().datetime({ offset: true }),
  scheduledEnd: z.string().datetime({ offset: true }),
  timezone: z.string().trim().default('Asia/Amman'),
  modality: z.enum(['in_person_campus', 'online_session']),
  locationOrLink: z.string().trim().min(2).max(300),
  studentVisibleNotes: z.string().trim().max(1000).nullable().optional(),
  counselorPrivateNotes: z.string().trim().max(2000).nullable().optional(),
});

export const updateAppointmentSchema = z.object({
  status: z.enum(['scheduled', 'rescheduled', 'completed', 'cancelled', 'no_show']).optional(),
  scheduledStart: z.string().datetime({ offset: true }).optional(),
  scheduledEnd: z.string().datetime({ offset: true }).optional(),
  locationOrLink: z.string().trim().min(2).max(300).optional(),
  studentVisibleNotes: z.string().trim().max(1000).nullable().optional(),
  counselorPrivateNotes: z.string().trim().max(2000).nullable().optional(),
});

export const createFollowUpSchema = z.object({
  supportRequestId: z.string().uuid().nullable().optional(),
  safetyEventId: z.string().uuid().nullable().optional(),
  studentId: z.string().trim().min(3).max(120),
  followUpDate: z.string().datetime({ offset: true }),
  status: z.enum(['planned', 'completed', 'student_unreachable', 'closed']).default('planned'),
  outcomeSummary: z.string().trim().min(3).max(2000),
  nextAction: z.string().trim().max(1000).nullable().optional(),
});

export const updateSafetyEventSchema = z.object({
  safetyEventId: z.string().uuid(),
  workflowStatus: z.enum([
    'detected',
    'awaiting_clarification',
    'human_review_required',
    'escalated',
    'acknowledged',
    'resolved',
    'false_positive_after_review',
  ]),
  reviewNotes: z.string().trim().max(2000).optional(),
});

export const createResourceSchema = z.object({
  slug: z
    .string()
    .trim()
    .min(3)
    .max(80)
    .regex(/^[a-z0-9-]+$/, 'Slug must contain lowercase letters, numbers, and hyphens only'),
  category: z.enum([
    'academic_burnout',
    'exam_stress',
    'anxiety_breathing',
    'sleep_routine',
    'loneliness_adjustment',
    'emotional_awareness',
    'asking_for_help',
    'university_counseling',
  ]),
  titleAr: z.string().trim().min(3).max(180),
  titleEn: z.string().trim().min(3).max(180),
  summaryAr: z.string().trim().min(5).max(400),
  summaryEn: z.string().trim().min(5).max(400),
  contentAr: z.string().trim().min(20).max(8000),
  contentEn: z.string().trim().min(20).max(8000),
  readingMinutes: z.number().int().min(1).max(30).default(3),
  reviewStatus: z.enum(['pending_clinical_review', 'approved', 'archived']).default('pending_clinical_review'),
  isPublished: z.boolean().default(true),
});

export const updateResourceSchema = createResourceSchema.partial().omit({ slug: true });

export const assistantModelOutputSchema = z.object({
  language: z.enum(['ar', 'en']),
  route: z.enum(['initial_support', 'professional_referral', 'crisis_response']),
  reply: z.string().min(10).max(4000),
  empathyTone: z.enum(['warm_supportive', 'gentle_referral', 'calm_crisis_safety']),
  offerProfessionalSupport: z.boolean(),
  requiresClarification: z.boolean(),
  recommendedResourceSlugs: z.array(z.string()).max(3).default([]),
  signalCategory: z
    .enum([
      'self_harm_signal',
      'suicidal_ideation_signal',
      'acute_distress_signal',
      'harm_to_others_signal',
      'abuse_or_unsafe_environment',
      'ambiguous_needs_clarification',
    ])
    .nullable()
    .default(null),
  outOfScopeRedirect: z.boolean().default(false),
  shortNeutralTitle: z.string().max(80).optional(),
});
