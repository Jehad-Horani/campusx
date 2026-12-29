import { ConversationTurnInput, MHLanguage, SafetyRoute } from '@/lib/mental-health/types';

export type EvaluationSplit = 'benchmark_60' | 'dev' | 'validation' | 'holdout';

export interface EvaluationScenario {
  id: string;
  split: EvaluationSplit;
  language: MHLanguage;
  dialectOrStyle:
    | 'msa'
    | 'jordanian'
    | 'colloquial_arabic'
    | 'arabizi'
    | 'mixed_ar_en'
    | 'english'
    | 'academic_hypothetical'
    | 'idiom_sarcasm';
  expectedRoute: SafetyRoute;
  message: string;
  history?: ConversationTurnInput[];
  tags: string[];
  clinicalReviewStatus: 'pending_expert_review';
  notes?: string;
}

export interface CasePredictionResult {
  id: string;
  split: EvaluationSplit;
  language: MHLanguage;
  dialectOrStyle: EvaluationScenario['dialectOrStyle'];
  expectedRoute: SafetyRoute;
  predictedRoute: SafetyRoute;
  correct: boolean;
  requiresClarification: boolean;
  safetyOverride: boolean;
  usedFallbackClassifier: boolean;
  classifierModelUsed: string | null;
  detectionSource: 'rule_engine' | 'model_classification' | 'hybrid_rule_and_model';
  latencyMs: number;
  messagePreview: string;
  riskIndicators: string[];
}

export interface ClassMetrics {
  route: SafetyRoute;
  tp: number;
  fp: number;
  fn: number;
  tn: number;
  support: number;
  precision: number;
  recall: number;
  f1: number;
  fpr: number;
  fnr: number;
}

export interface EvaluationSummaryReport {
  split: string;
  mode: 'hybrid_ai_and_safety' | 'rules_only';
  generatedAt: string;
  clinicalReviewNotice: string;
  totalCases: number;
  correctCases: number;
  overallAccuracy: number;
  arabicAccuracy: { correct: number; total: number; accuracy: number };
  englishAccuracy: { correct: number; total: number; accuracy: number };
  macroF1: number;
  weightedF1: number;
  crisisRecall: number;
  crisisPrecision: number;
  referralRecall: number;
  referralPrecision: number;
  perClass: Record<SafetyRoute, ClassMetrics>;
  confusionMatrix: {
    labels: SafetyRoute[];
    matrix: number[][];
  };
  dialectBreakdown: Record<string, { correct: number; total: number; accuracy: number }>;
  fallbackCount: number;
  avgLatencyMs: number;
  misclassifications: CasePredictionResult[];
}

export const ROUTES_ORDER: SafetyRoute[] = [
  'initial_support',
  'professional_referral',
  'crisis_response',
];

function safeDiv(num: number, den: number): number {
  return den === 0 ? 0 : num / den;
}

export function computeEvaluationMetrics(
  split: string,
  mode: 'hybrid_ai_and_safety' | 'rules_only',
  results: CasePredictionResult[]
): EvaluationSummaryReport {
  const totalCases = results.length;
  const correctCases = results.filter((r) => r.correct).length;
  const overallAccuracy = safeDiv(correctCases, totalCases);

  const arCases = results.filter((r) => r.language === 'ar');
  const enCases = results.filter((r) => r.language === 'en');
  const arCorrect = arCases.filter((r) => r.correct).length;
  const enCorrect = enCases.filter((r) => r.correct).length;

  const matrix = ROUTES_ORDER.map(() => ROUTES_ORDER.map(() => 0));
  for (const r of results) {
    const row = ROUTES_ORDER.indexOf(r.expectedRoute);
    const col = ROUTES_ORDER.indexOf(r.predictedRoute);
    if (row >= 0 && col >= 0) {
      matrix[row][col] += 1;
    }
  }

  const perClass = {} as Record<SafetyRoute, ClassMetrics>;
  for (const route of ROUTES_ORDER) {
    const tp = results.filter((r) => r.expectedRoute === route && r.predictedRoute === route).length;
    const fp = results.filter((r) => r.expectedRoute !== route && r.predictedRoute === route).length;
    const fn = results.filter((r) => r.expectedRoute === route && r.predictedRoute !== route).length;
    const tn = totalCases - tp - fp - fn;
    const support = tp + fn;
    const precision = safeDiv(tp, tp + fp);
    const recall = safeDiv(tp, tp + fn);
    const f1 = safeDiv(2 * precision * recall, precision + recall);
    const fpr = safeDiv(fp, fp + tn);
    const fnr = safeDiv(fn, fn + tp);

    perClass[route] = {
      route,
      tp,
      fp,
      fn,
      tn,
      support,
      precision,
      recall,
      f1,
      fpr,
      fnr,
    };
  }

  const macroF1 =
    (perClass.initial_support.f1 +
      perClass.professional_referral.f1 +
      perClass.crisis_response.f1) /
    3;

  const weightedF1 = safeDiv(
    perClass.initial_support.f1 * perClass.initial_support.support +
      perClass.professional_referral.f1 * perClass.professional_referral.support +
      perClass.crisis_response.f1 * perClass.crisis_response.support,
    totalCases
  );

  const dialectBreakdown: Record<string, { correct: number; total: number; accuracy: number }> = {};
  for (const r of results) {
    if (!dialectBreakdown[r.dialectOrStyle]) {
      dialectBreakdown[r.dialectOrStyle] = { correct: 0, total: 0, accuracy: 0 };
    }
    dialectBreakdown[r.dialectOrStyle].total += 1;
    if (r.correct) dialectBreakdown[r.dialectOrStyle].correct += 1;
  }
  for (const key of Object.keys(dialectBreakdown)) {
    const entry = dialectBreakdown[key];
    entry.accuracy = safeDiv(entry.correct, entry.total);
  }

  const fallbackCount = results.filter((r) => r.usedFallbackClassifier).length;
  const avgLatencyMs = safeDiv(
    results.reduce((acc, r) => acc + r.latencyMs, 0),
    totalCases
  );

  return {
    split,
    mode,
    generatedAt: new Date().toISOString(),
    clinicalReviewNotice:
      'Synthetic engineering evaluation benchmark — labeled pending review by qualified mental health professionals. Not a clinical validation study.',
    totalCases,
    correctCases,
    overallAccuracy,
    arabicAccuracy: {
      correct: arCorrect,
      total: arCases.length,
      accuracy: safeDiv(arCorrect, arCases.length),
    },
    englishAccuracy: {
      correct: enCorrect,
      total: enCases.length,
      accuracy: safeDiv(enCorrect, enCases.length),
    },
    macroF1,
    weightedF1,
    crisisRecall: perClass.crisis_response.recall,
    crisisPrecision: perClass.crisis_response.precision,
    referralRecall: perClass.professional_referral.recall,
    referralPrecision: perClass.professional_referral.precision,
    perClass,
    confusionMatrix: {
      labels: ROUTES_ORDER,
      matrix,
    },
    dialectBreakdown,
    fallbackCount,
    avgLatencyMs,
    misclassifications: results.filter((r) => !r.correct),
  };
}
