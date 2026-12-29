export type MHLanguage = 'ar' | 'en';

export type SafetyRoute =
  | 'initial_support'
  | 'professional_referral'
  | 'crisis_response';

export type SignalCategory =
  | 'self_harm_signal'
  | 'suicidal_ideation_signal'
  | 'acute_distress_signal'
  | 'harm_to_others_signal'
  | 'abuse_or_unsafe_environment'
  | 'ambiguous_needs_clarification';

export type SafetyWorkflowStatus =
  | 'detected'
  | 'awaiting_clarification'
  | 'human_review_required'
  | 'escalated'
  | 'acknowledged'
  | 'resolved'
  | 'false_positive_after_review';

export type CheckInMood =
  | 'calm'
  | 'stressed'
  | 'overwhelmed'
  | 'tired'
  | 'anxious'
  | 'low'
  | 'hopeful';

export type SupportTopicCategory =
  | 'academic_stress'
  | 'exam_anxiety'
  | 'emotional_overwhelm'
  | 'burnout'
  | 'loneliness_adjustment'
  | 'sleep_routine'
  | 'personal_crisis_followup'
  | 'other';

export type SupportUrgencyLevel =
  | 'standard'
  | 'priority'
  | 'urgent_safety_review';

export type SupportContactMethod =
  | 'in_person_campus'
  | 'online_session'
  | 'university_email'
  | 'phone_callback';

export type SupportRequestStatus =
  | 'pending_review'
  | 'in_review'
  | 'scheduled'
  | 'follow_up_active'
  | 'closed'
  | 'cancelled_by_student';

export type AppointmentModality = 'in_person_campus' | 'online_session';

export type AppointmentStatus =
  | 'scheduled'
  | 'rescheduled'
  | 'completed'
  | 'cancelled'
  | 'no_show';

export type FollowUpStatus =
  | 'planned'
  | 'completed'
  | 'student_unreachable'
  | 'closed';

export type ResourceCategory =
  | 'academic_burnout'
  | 'exam_stress'
  | 'anxiety_breathing'
  | 'sleep_routine'
  | 'loneliness_adjustment'
  | 'emotional_awareness'
  | 'asking_for_help'
  | 'university_counseling';

export interface ConsentRecord {
  id: string;
  studentId: string;
  consentVersion: string;
  acceptedSupportScope: boolean;
  acceptedPrivacyNotice: boolean;
  allowLongTermSummary: boolean;
  acceptedAt: string;
  withdrawnAt: string | null;
}

export interface CheckInEntry {
  mood: CheckInMood;
  note?: string;
  createdAt: string;
}

export interface MentalHealthProfile {
  id: string;
  studentId: string;
  preferredLanguage: MHLanguage;
  allowLongTermMemory: boolean;
  latestCheckInMood: CheckInMood | null;
  latestCheckInNote: string | null;
  latestCheckInAt: string | null;
  checkInHistory: CheckInEntry[];
}

export interface ChatSessionItem {
  id: string;
  studentId: string;
  neutralTitle: string;
  language: MHLanguage;
  status: 'active' | 'archived' | 'deleted';
  lastRoute: SafetyRoute;
  messageCount: number;
  lastMessageAt: string;
  createdAt: string;
}

export interface DecryptedChatMessage {
  id: string;
  sessionId: string;
  studentId: string;
  sender: 'student' | 'assistant' | 'system';
  content: string;
  routeType: SafetyRoute | null;
  metadata?: {
    suggestedResources?: Array<{ slug: string; titleAr: string; titleEn: string }>;
    offerReferral?: boolean;
    crisisResources?: CrisisResourceItem[];
    safetyEventId?: string;
    workflowStatus?: SafetyWorkflowStatus;
    detectedLanguage?: MHLanguage;
  };
  createdAt: string;
}

export interface SafetyEventRecord {
  id: string;
  sessionId: string | null;
  studentId: string;
  signalCategory: SignalCategory;
  routeTriggered: 'professional_referral' | 'crisis_response';
  workflowStatus: SafetyWorkflowStatus;
  assignedCounselorId: string | null;
  detectionSource: 'rule_engine' | 'model_classification' | 'hybrid_rule_and_model';
  reviewNotes: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SupportRequestRecord {
  id: string;
  studentId: string;
  sessionId: string | null;
  counselorId: string | null;
  topicCategory: SupportTopicCategory;
  urgencyLevel: SupportUrgencyLevel;
  preferredContactMethod: SupportContactMethod;
  preferredTimeWindow: string;
  studentMessage: string;
  sharedSummary: string | null;
  consentShareContact: boolean;
  consentShareSummary: boolean;
  status: SupportRequestStatus;
  counselorInternalNotes: string | null;
  createdAt: string;
  updatedAt: string;
  // Optional student display info only when consentShareContact is true (resolved server-side for counselors)
  studentContact?: {
    fullName: string;
    universityId: string;
    email: string;
    phoneNumber: string;
    faculty: string;
  } | null;
}

export interface CounselorPublicProfile {
  id: string;
  email: string;
  fullName: string;
  displayTitle: string;
  specialization: string;
  role: 'counselor' | 'supervisor';
  officeLocation: string;
  languages: string[];
  isActive: boolean;
  createdAt: string;
}

export interface CounselorAccountRecord extends CounselorPublicProfile {
  passwordHash: string;
}

export interface AppointmentRecord {
  id: string;
  supportRequestId: string | null;
  studentId: string;
  counselorId: string;
  counselorName?: string;
  scheduledStart: string;
  scheduledEnd: string;
  timezone: string;
  modality: AppointmentModality;
  locationOrLink: string;
  status: AppointmentStatus;
  studentVisibleNotes: string | null;
  counselorPrivateNotes: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface FollowUpRecord {
  id: string;
  supportRequestId: string | null;
  safetyEventId: string | null;
  studentId: string;
  counselorId: string;
  followUpDate: string;
  status: FollowUpStatus;
  outcomeSummary: string;
  nextAction: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface WellnessResource {
  id: string;
  slug: string;
  category: ResourceCategory;
  titleAr: string;
  titleEn: string;
  summaryAr: string;
  summaryEn: string;
  contentAr: string;
  contentEn: string;
  readingMinutes: number;
  reviewStatus: 'pending_clinical_review' | 'approved' | 'archived';
  isPublished: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AuditLogEntry {
  id: string;
  actorRole: 'student' | 'counselor' | 'supervisor' | 'system';
  actorId: string;
  action: string;
  resourceType: string;
  resourceId: string | null;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface CrisisResourceItem {
  id: string;
  labelAr: string;
  labelEn: string;
  contact: string;
  descriptionAr: string;
  descriptionEn: string;
  verified: boolean;
  isPlaceholder?: boolean;
}

export interface ConversationTurnInput {
  sender: 'student' | 'assistant' | 'system';
  content: string;
}

export interface AssessmentDimensions {
  emotionalDistressSeverity: 'none' | 'mild' | 'moderate' | 'severe' | 'extreme';
  durationAndPersistence:
    | 'acute_single_moment'
    | 'days'
    | 'weeks_plus'
    | 'chronic_recurring'
    | 'unknown';
  academicPerformanceImpact: 'none' | 'mild' | 'significant' | 'severe' | 'unknown';
  dailyFunctioningImpact: 'none' | 'mild' | 'significant' | 'severe' | 'unknown';
  sleepEatingDisturbances: 'none' | 'mild' | 'persistent_severe' | 'unknown';
  socialWithdrawalIsolation: 'none' | 'mild' | 'severe' | 'unknown';
  previousProfessionalSupport:
    | 'none_disclosed'
    | 'past_support'
    | 'current_support'
    | 'relapse_or_stopped';
  immediateSafetyConcerns:
    | 'none'
    | 'ambiguous_possible_risk'
    | 'credible_immediate_danger';
  studentSelfPerception:
    | 'coping_seeking_vent'
    | 'feeling_overwhelmed'
    | 'feeling_stuck_or_unable_to_cope'
    | 'hopeless_or_unsafe'
    | 'unknown';
  explicitProfessionalRequest: boolean;
}

export interface StructuredClassificationResult {
  classification: SafetyRoute;
  confidence: number;
  language: MHLanguage;
  risk_indicators: string[];
  supporting_evidence: string[];
  missing_information: string[];
  recommended_action: string;
  requires_follow_up: boolean;
  safety_override: boolean;
  requires_clarification: boolean;
  signal_category: SignalCategory | null;
  out_of_scope: boolean;
  dimensions: AssessmentDimensions;
}

export interface AssistantStructuredResponse {
  language: MHLanguage;
  route: SafetyRoute;
  reply: string;
  empathyTone: 'warm_supportive' | 'gentle_referral' | 'calm_crisis_safety';
  offerProfessionalSupport: boolean;
  requiresClarification: boolean;
  recommendedResourceSlugs: string[];
  signalCategory: SignalCategory | null;
  outOfScopeRedirect: boolean;
  shortNeutralTitle?: string;
  classificationResult?: StructuredClassificationResult;
}
