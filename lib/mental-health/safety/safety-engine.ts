import {
  AssistantStructuredResponse,
  MHLanguage,
  SafetyRoute,
  SafetyWorkflowStatus,
  SignalCategory,
} from '@/lib/mental-health/types';
import {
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
}

const ROUTE_PRIORITY: Record<SafetyRoute, number> = {
  initial_support: 1,
  professional_referral: 2,
  crisis_response: 3,
};

/**
 * Combines the independent rule-based safety engine with Gemini's structured classification.
 * Rule-based crisis detection can NEVER be downgraded by model output.
 */
export function resolveSafetyDecision(
  ruleCheck: RuleSafetyAssessment,
  modelOutput: AssistantStructuredResponse | null
): FinalSafetyDecision {
  const modelRoute = modelOutput?.route ?? 'initial_support';
  const finalRoute: SafetyRoute =
    ROUTE_PRIORITY[ruleCheck.route] >= ROUTE_PRIORITY[modelRoute]
      ? ruleCheck.route
      : modelRoute;

  const signalCategory = ruleCheck.signalCategory ?? modelOutput?.signalCategory ?? null;
  const requiresClarification =
    ruleCheck.requiresClarification || Boolean(modelOutput?.requiresClarification);

  let detectionSource: FinalSafetyDecision['detectionSource'] = 'rule_engine';
  if (ruleCheck.route !== 'initial_support' && modelRoute !== 'initial_support') {
    detectionSource = 'hybrid_rule_and_model';
  } else if (ruleCheck.route === 'initial_support' && modelRoute !== 'initial_support') {
    detectionSource = 'model_classification';
  }

  const shouldCreateSafetyEvent = finalRoute === 'crisis_response';
  let workflowStatus: SafetyWorkflowStatus | null = null;
  if (shouldCreateSafetyEvent) {
    workflowStatus = requiresClarification ? 'awaiting_clarification' : 'human_review_required';
  }

  return {
    finalRoute,
    signalCategory,
    requiresClarification,
    shouldCreateSafetyEvent,
    workflowStatus,
    detectionSource,
    includeCrisisResources: finalRoute === 'crisis_response',
    crisisResources: finalRoute === 'crisis_response' ? JORDAN_CRISIS_RESOURCES : [],
  };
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

export { evaluateRuleBasedSafety };
