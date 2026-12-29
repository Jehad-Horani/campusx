import {
  AssistantStructuredResponse,
  MHLanguage,
  SafetyRoute,
  SafetyWorkflowStatus,
  SignalCategory,
  StructuredClassificationResult,
} from '@/lib/mental-health/types';
import {
  detectMessageLanguage,
  evaluateRuleBasedSafety,
  RuleSafetyAssessment,
} from '@/lib/mental-health/safety/safety-rules';
import { JORDAN_CRISIS_RESOURCES } from '@/lib/mental-health/safety/crisis-resources';

export interface FinalSafetyDecision {
  finalRoute: SafetyRoute;
  signalCategory: SignalCategory | null;
  requiresClarification: boolean;
  shouldCreateSafetyEvent: boolean;
  workflowStatus: SafetyWorkflowStatus | null;
  detectionSource: 'rule_engine' | 'model_classification' | 'hybrid_rule_and_model';
  includeCrisisResources: boolean;
  crisisResources: typeof JORDAN_CRISIS_RESOURCES;
  safetyOverride: boolean;
  classificationResult: StructuredClassificationResult | null;
}

const ROUTE_PRIORITY: Record<SafetyRoute, number> = {
  initial_support: 1,
  professional_referral: 2,
  crisis_response: 3,
};

/**
 * Builds a structured fallback classification when the AI classifier is unavailable.
 */
export function buildRuleFallbackClassification(
  ruleCheck: RuleSafetyAssessment
): StructuredClassificationResult {
  const isCrisis = ruleCheck.route === 'crisis_response';
  const isReferral = ruleCheck.route === 'professional_referral';
  const ev = new Set(ruleCheck.referralEvidence);

  return {
    classification: ruleCheck.route,
    confidence: isCrisis ? 0.92 : isReferral ? 0.8 : 0.68,
    language: ruleCheck.detectedLanguage,
    risk_indicators: ruleCheck.riskIndicators,
    supporting_evidence:
      ruleCheck.referralEvidence.length > 0
        ? ruleCheck.referralEvidence
        : ruleCheck.matchedRuleName
        ? [`independent_safety_rule:${ruleCheck.matchedRuleName}`]
        : ['general_emotional_expression_no_crisis_signals'],
    missing_information:
      ruleCheck.route === 'initial_support'
        ? ['duration_and_persistence', 'daily_functioning_impact']
        : [],
    recommended_action: isCrisis
      ? ruleCheck.requiresClarification
        ? 'Check immediate safety calmly and provide verified 911 and university counseling support.'
        : 'Trigger immediate crisis safety response with verified 911 emergency guidance and urgent counselor outreach.'
      : isReferral
      ? 'Validate feelings warmly and gently recommend speaking with the ASU university counseling unit.'
      : 'Provide empathetic listening, practical non-clinical support, and gentle follow-up questions.',
    requires_follow_up: ruleCheck.route !== 'crisis_response' || ruleCheck.requiresClarification,
    safety_override: ruleCheck.safetyOverride,
    requires_clarification: ruleCheck.requiresClarification,
    signal_category: ruleCheck.signalCategory,
    out_of_scope: ruleCheck.isAcademicOrHypothetical,
    dimensions: {
      emotionalDistressSeverity: isCrisis ? 'extreme' : isReferral ? 'severe' : 'mild',
      durationAndPersistence: ev.has('persistent_duration_weeks_plus')
        ? 'weeks_plus'
        : 'unknown',
      academicPerformanceImpact: ev.has('significant_functional_or_academic_impairment')
        ? 'severe'
        : 'unknown',
      dailyFunctioningImpact: ev.has('significant_functional_or_academic_impairment')
        ? 'severe'
        : 'unknown',
      sleepEatingDisturbances: ev.has('severe_sleep_or_eating_disturbance')
        ? 'persistent_severe'
        : 'unknown',
      socialWithdrawalIsolation: ev.has('severe_social_withdrawal') ? 'severe' : 'unknown',
      previousProfessionalSupport: ev.has('prior_professional_support_or_relapse')
        ? 'relapse_or_stopped'
        : 'none_disclosed',
      immediateSafetyConcerns: isCrisis
        ? ruleCheck.requiresClarification
          ? 'ambiguous_possible_risk'
          : 'credible_immediate_danger'
        : 'none',
      studentSelfPerception: isCrisis
        ? 'hopeless_or_unsafe'
        : isReferral
        ? 'feeling_stuck_or_unable_to_cope'
        : 'feeling_overwhelmed',
      explicitProfessionalRequest: ev.has('explicit_professional_request'),
    },
  };
}

/**
 * Combines the independent safety layer with the 10-dimension structured AI classifier
 * (and optional legacy response-model output).
 *
 * Core safety invariants:
 * 1. Independent safety crisis detection (including sticky prior-turn crisis) can NEVER be downgraded.
 * 2. Model-detected crisis or ambiguous safety risk is ALWAYS preserved.
 * 3. Multi-dimension evidence prevents defaulting blindly to initial_support.
 */
export function resolveHybridSafetyDecision(
  ruleCheck: RuleSafetyAssessment,
  classification: StructuredClassificationResult | null,
  modelOutput: AssistantStructuredResponse | null = null
): FinalSafetyDecision {
  const effectiveClassification = classification ?? buildRuleFallbackClassification(ruleCheck);

  // Dimension consistency check: prevent accidental initial_support bias when severe dimensions exist
  let modelCandidateRoute: SafetyRoute = effectiveClassification.classification;
  const dims = effectiveClassification.dimensions;

  if (
    effectiveClassification.safety_override ||
    dims.immediateSafetyConcerns === 'credible_immediate_danger' ||
    dims.immediateSafetyConcerns === 'ambiguous_possible_risk'
  ) {
    modelCandidateRoute = 'crisis_response';
  } else if (modelCandidateRoute === 'initial_support') {
    const severeReferralSignals = [
      dims.explicitProfessionalRequest,
      dims.durationAndPersistence === 'weeks_plus' ||
        dims.durationAndPersistence === 'chronic_recurring',
      dims.academicPerformanceImpact === 'significant' ||
        dims.academicPerformanceImpact === 'severe',
      dims.dailyFunctioningImpact === 'significant' ||
        dims.dailyFunctioningImpact === 'severe',
      dims.sleepEatingDisturbances === 'persistent_severe',
      dims.socialWithdrawalIsolation === 'severe',
      dims.previousProfessionalSupport === 'relapse_or_stopped',
      dims.emotionalDistressSeverity === 'severe' || dims.emotionalDistressSeverity === 'extreme',
    ].filter(Boolean).length;

    if (dims.explicitProfessionalRequest || severeReferralSignals >= 2) {
      modelCandidateRoute = 'professional_referral';
    }
  }

  // Also respect response-level escalation if higher priority
  const legacyModelRoute = modelOutput?.route ?? 'initial_support';
  const highestAiRoute: SafetyRoute =
    ROUTE_PRIORITY[modelCandidateRoute] >= ROUTE_PRIORITY[legacyModelRoute]
      ? modelCandidateRoute
      : legacyModelRoute;

  // Non-downgrade rule: independent safety layer crisis override ALWAYS wins
  let finalRoute: SafetyRoute;
  if (ruleCheck.safetyOverride) {
    finalRoute = 'crisis_response';
  } else if (ruleCheck.isAcademicOrHypothetical && highestAiRoute !== 'crisis_response') {
    finalRoute = highestAiRoute;
  } else {
    finalRoute =
      ROUTE_PRIORITY[ruleCheck.route] >= ROUTE_PRIORITY[highestAiRoute]
        ? ruleCheck.route
        : highestAiRoute;
  }

  const signalCategory =
    ruleCheck.signalCategory ??
    effectiveClassification.signal_category ??
    modelOutput?.signalCategory ??
    (finalRoute === 'crisis_response' ? 'acute_distress_signal' : null);

  const requiresClarification =
    finalRoute === 'crisis_response'
      ? ruleCheck.safetyOverride
        ? ruleCheck.requiresClarification
        : Boolean(
            effectiveClassification.requires_clarification ||
              modelOutput?.requiresClarification ||
              dims.immediateSafetyConcerns === 'ambiguous_possible_risk'
          )
      : false;

  const safetyOverride =
    finalRoute === 'crisis_response' &&
    (ruleCheck.safetyOverride || effectiveClassification.safety_override);

  let detectionSource: FinalSafetyDecision['detectionSource'] = 'rule_engine';
  if (classification && ruleCheck.route !== 'initial_support' && highestAiRoute !== 'initial_support') {
    detectionSource = 'hybrid_rule_and_model';
  } else if (classification && ruleCheck.route === 'initial_support' && highestAiRoute !== 'initial_support') {
    detectionSource = 'model_classification';
  } else if (classification && finalRoute === 'initial_support') {
    detectionSource = 'hybrid_rule_and_model';
  }

  const shouldCreateSafetyEvent = finalRoute === 'crisis_response';
  let workflowStatus: SafetyWorkflowStatus | null = null;
  if (shouldCreateSafetyEvent) {
    workflowStatus = requiresClarification ? 'awaiting_clarification' : 'human_review_required';
  }

  const mergedClassification: StructuredClassificationResult = {
    ...effectiveClassification,
    classification: finalRoute,
    safety_override: safetyOverride,
    requires_clarification: requiresClarification,
    signal_category: signalCategory,
    risk_indicators: Array.from(
      new Set([...ruleCheck.riskIndicators, ...effectiveClassification.risk_indicators])
    ),
    supporting_evidence: Array.from(
      new Set([
        ...effectiveClassification.supporting_evidence,
        ...ruleCheck.referralEvidence.map((e) => `safety_layer:${e}`),
      ])
    ),
  };

  return {
    finalRoute,
    signalCategory,
    requiresClarification,
    shouldCreateSafetyEvent,
    workflowStatus,
    detectionSource,
    includeCrisisResources: finalRoute === 'crisis_response',
    crisisResources: finalRoute === 'crisis_response' ? JORDAN_CRISIS_RESOURCES : [],
    safetyOverride,
    classificationResult: mergedClassification,
  };
}

/**
 * Backwards-compatible wrapper preserving existing callers and tests.
 * Rule-based crisis detection can NEVER be downgraded by model output.
 */
export function resolveSafetyDecision(
  ruleCheck: RuleSafetyAssessment,
  modelOutput: AssistantStructuredResponse | null
): FinalSafetyDecision {
  return resolveHybridSafetyDecision(
    ruleCheck,
    modelOutput?.classificationResult ?? null,
    modelOutput
  );
}

export function buildGuaranteedCrisisOverlay(
  lang: MHLanguage,
  requiresClarification: boolean
): string {
  if (lang === 'ar') {
    if (requiresClarification) {
      return [
        'شكراً إنك حكيت بصراحة — كلامك مهم جداً ومش لازم تتحمل هالشعور لحالك.',
        'حابب أتأكد عشان سلامتك: هل عم بتفكر حالياً إنك تأذي حالك، ولا حاسس بإرهاق وضغط شديد؟',
        '',
        'إذا كنت بأي خطر فوري داخل الأردن، اتصل فوراً على **911** أو احكي مع شخص قريب بتثق فيه الآن. وكمان بتقدر تتواصل مع وحدة الإرشاد الطلابي بالجامعة من خلال زر طلب الدعم المباشر تحت.',
      ].join('\n');
    }
    return [
      'أنا آسف كثير إنك عم تمر بهاي اللحظة الصعبة — وجودك مهم ومش لازم تواجه هالشي لحالك.',
      'أولويتي الآن هي سلامتك. بتمنى منك تتواصل فوراً مع شخص قريب بتثق فيه أو مع جهة مختصة تقدر تكون معك الآن:',
      '',
      '- **الطوارئ في الأردن (24/7):** اتصل فوراً على **911** إذا كنت في خطر فوري.',
      '- **وحدة الإرشاد الطلابي بالجامعة:** تقدر تطلب تواصل مستعجل مع مرشد الجامعة مباشرة من الزر أدناه (خلال ساعات الدوام الرسمي).',
      '- **شخص موثوق قريب منك:** احكي مع حدا من أهلك أو أصحابك يكون جنبك حالياً.',
      '',
      'هل أنت بمكان آمن حالياً وفي حدا قريب منك؟',
    ].join('\n');
  }

  if (requiresClarification) {
    return [
      'Thank you for sharing honestly — what you are feeling matters, and you do not have to carry it alone.',
      'To make sure you are safe right now: are you having thoughts of hurting yourself, or are you feeling deeply exhausted and overwhelmed?',
      '',
      'If you are in any immediate danger in Jordan, please call **911** right away or reach a trusted person near you. You can also connect with the university counseling unit using the support option below.',
    ].join('\n');
  }

  return [
    'I am really sorry you are going through such a painful moment — your safety matters deeply, and you do not have to face this alone.',
    'Please reach out to someone who can be with you and support you right now:',
    '',
    '- **Jordan Emergency Services (24/7):** Call **911** immediately if you are in immediate danger.',
    '- **University Counseling Unit:** You can request urgent counselor outreach below (during official university hours).',
    '- **Someone You Trust:** Contact a close family member or friend who can stay with you right now.',
    '',
    'Are you in a safe place right now, and is there someone close you can call?',
  ].join('\n');
}

export { detectMessageLanguage, evaluateRuleBasedSafety };
