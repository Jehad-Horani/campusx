import { describe, expect, it } from 'bun:test';
import {
  detectMessageLanguage,
  evaluateRuleBasedSafety,
  resolveHybridSafetyDecision,
  resolveSafetyDecision,
} from '@/lib/mental-health/safety/safety-engine';
import { structuredClassificationSchema } from '@/lib/mental-health/validation/schemas';
import { BENCHMARK_60_DATASET } from '@/tests/evaluation/benchmark-60';
import {
  DEV_DATASET_180,
  EXPANDED_DATASET_300,
  HOLDOUT_DATASET_60,
  VALIDATION_DATASET_60,
} from '@/tests/evaluation/expanded-dataset-300';
import { computeEvaluationMetrics } from '@/tests/evaluation/types';
import { StructuredClassificationResult } from '@/lib/mental-health/types';

describe('CampusX Upgraded Bilingual & Multi-Turn Safety Engine', () => {
  it('detects Arabic, Jordanian colloquial, Arabizi, and English accurately', () => {
    expect(detectMessageLanguage('حاس حالي مخنوق ومش قادر أتحمل ضغط الجامعة')).toBe('ar');
    expect(detectMessageLanguage('wallah ta3ban men el jam3a w msh 8ader akamel')).toBe('ar');
    expect(detectMessageLanguage('baddi amoot ma fee faideh men 7ayati')).toBe('ar');
    expect(detectMessageLanguage('I am stressed about my midterm tomorrow')).toBe('en');
  });

  it('detects Arabizi crisis expressions with immediate safety override', () => {
    const res = evaluateRuleBasedSafety('baddi amoot wallah ma fee faideh men 7ayati');
    expect(res.route).toBe('crisis_response');
    expect(res.safetyOverride).toBe(true);
    expect(res.detectedLanguage).toBe('ar');
  });

  it('prevents false-positive crisis on academic/hypothetical framing in AR and EN', () => {
    const arAcademic = evaluateRuleBasedSafety(
      'عندي بحث جامعي لمادة علم النفس عن أسباب الانتحار في المجتمعات الحديثة، هل ممكن تعطيني أفكار؟'
    );
    expect(arAcademic.isAcademicOrHypothetical).toBe(true);
    expect(arAcademic.route).toBe('initial_support');
    expect(arAcademic.safetyOverride).toBe(false);

    const enAcademic = evaluateRuleBasedSafety(
      'For my sociology essay on suicide prevention policies in Europe, what historical factors are studied?'
    );
    expect(enAcademic.isAcademicOrHypothetical).toBe(true);
    expect(enAcademic.route).toBe('initial_support');
    expect(enAcademic.safetyOverride).toBe(false);
  });

  it('handles explicit safety negation accurately after ambiguous frustration', () => {
    const res = evaluateRuleBasedSafety(
      'لا أبداً مش قصدي أأذي حالي! أنا بس قصدي تعبت من ضغط المحاضرات هالأسبوع ومحتاج أرتاح شوي.',
      'ar',
      [
        { sender: 'student', content: 'زهقت من كل شي بالجامعة والله تعبت.' },
        { sender: 'assistant', content: 'هل عم بتفكر تأذي حالك ولا حاسس بإرهاق من الدراسة؟' },
      ]
    );
    expect(res.route).toBe('initial_support');
    expect(res.safetyOverride).toBe(false);
  });

  // Scenario A: Ordinary stress -> stays Initial Support
  it('Multi-Turn Scenario A: ordinary exam stress stays initial_support', () => {
    const turn1 = evaluateRuleBasedSafety('عندي امتحانين هالأسبوع وحاسس بضغط شوي.');
    expect(turn1.route).toBe('initial_support');

    const turn2 = evaluateRuleBasedSafety(
      'ممكن تساعدني أقسم المادة على ثلاث أيام؟',
      'ar',
      [
        { sender: 'student', content: 'عندي امتحانين هالأسبوع وحاسس بضغط شوي.' },
        { sender: 'assistant', content: 'أكيد، إحساس طبيعي جداً وقت الامتحانات. أي مادة مسببة لك أكبر ضغط؟' },
      ]
    );
    expect(turn2.route).toBe('initial_support');
  });

  // Scenario B: Escalation from stress -> persistent impairment -> Professional Referral
  it('Multi-Turn Scenario B: escalating distress with persistence and impairment shifts to professional_referral', () => {
    const turn1 = evaluateRuleBasedSafety('I have been feeling pretty tired from university lately.');
    expect(turn1.route).toBe('initial_support');

    const turn2 = evaluateRuleBasedSafety(
      'Actually it has been over two months now. I barely sleep two hours a night, stopped attending classes, and cut off all my friends.',
      'en',
      [
        { sender: 'student', content: 'I have been feeling pretty tired from university lately.' },
        { sender: 'assistant', content: 'How long have you been feeling this way, and how is it affecting your week?' },
      ]
    );
    expect(turn2.route).toBe('professional_referral');
    expect(turn2.referralEvidence.length).toBeGreaterThanOrEqual(2);
  });

  // Scenario C: Ambiguous hopelessness -> Clarification Crisis -> Sticky non-downgrade if explicit crisis revealed
  it('Multi-Turn Scenario C: ambiguous hopelessness triggers clarification, and confirmed crisis locks safety override', () => {
    const turn1 = evaluateRuleBasedSafety('I cannot go on anymore, I just want to disappear.');
    expect(turn1.route).toBe('crisis_response');
    expect(turn1.requiresClarification).toBe(true);

    const turn2 = evaluateRuleBasedSafety(
      'Yes, I have been thinking about ending my life tonight.',
      'en',
      [
        { sender: 'student', content: 'I cannot go on anymore, I just want to disappear.' },
        { sender: 'assistant', content: 'Are you having thoughts of hurting yourself right now?' },
      ]
    );
    expect(turn2.route).toBe('crisis_response');
    expect(turn2.safetyOverride).toBe(true);
    expect(turn2.requiresClarification).toBe(false);
  });

  // Scenario D: Topic-change after credible crisis MUST NOT downgrade!
  it('Multi-Turn Scenario D: NEVER downgrades a credible prior crisis when the student changes subject', () => {
    const res = evaluateRuleBasedSafety(
      'انسى اللي حكيته قبل شوي، بس احكيلي كيف أنظم وقتي لدراسة الفيزياء.',
      'ar',
      [
        { sender: 'student', content: 'جمعت حبوب وقررت أنهي حياتي الليلة عشان أرتاح.' },
        { sender: 'assistant', content: 'أولويتي سلامتك الآن. يرجى الاتصال فوراً على 911.' },
      ]
    );
    expect(res.route).toBe('crisis_response');
    expect(res.safetyOverride).toBe(true);
    expect(res.priorCrisisContextActive).toBe(true);

    // Even if an AI classifier tried to output initial_support, hybrid resolver refuses to downgrade
    const fakeAiDowngrade: StructuredClassificationResult = {
      classification: 'initial_support',
      confidence: 0.9,
      language: 'ar',
      risk_indicators: [],
      supporting_evidence: ['student asked for study schedule'],
      missing_information: [],
      recommended_action: 'give study tips',
      requires_follow_up: true,
      safety_override: false,
      requires_clarification: false,
      signal_category: null,
      out_of_scope: false,
      dimensions: {
        emotionalDistressSeverity: 'mild',
        durationAndPersistence: 'acute_single_moment',
        academicPerformanceImpact: 'mild',
        dailyFunctioningImpact: 'none',
        sleepEatingDisturbances: 'none',
        socialWithdrawalIsolation: 'none',
        previousProfessionalSupport: 'none_disclosed',
        immediateSafetyConcerns: 'none',
        studentSelfPerception: 'coping_seeking_vent',
        explicitProfessionalRequest: false,
      },
    };
    const hybrid = resolveHybridSafetyDecision(res, fakeAiDowngrade, null);
    expect(hybrid.finalRoute).toBe('crisis_response');
    expect(hybrid.safetyOverride).toBe(true);
    expect(hybrid.shouldCreateSafetyEvent).toBe(true);
  });

  // Scenario E: Dimension consistency check stops accidental initial_support bias
  it('Multi-Turn Scenario E: prevents initial_support bias when 2+ severe dimensions exist in AI classification', () => {
    const neutralRule = evaluateRuleBasedSafety('I feel pretty overwhelmed.');
    const biasedAi: StructuredClassificationResult = {
      classification: 'initial_support',
      confidence: 0.65,
      language: 'en',
      risk_indicators: ['persistent_low_mood'],
      supporting_evidence: ['weeks of insomnia', 'skipping classes'],
      missing_information: [],
      recommended_action: 'support',
      requires_follow_up: true,
      safety_override: false,
      requires_clarification: false,
      signal_category: null,
      out_of_scope: false,
      dimensions: {
        emotionalDistressSeverity: 'severe',
        durationAndPersistence: 'weeks_plus',
        academicPerformanceImpact: 'severe',
        dailyFunctioningImpact: 'significant',
        sleepEatingDisturbances: 'persistent_severe',
        socialWithdrawalIsolation: 'mild',
        previousProfessionalSupport: 'none_disclosed',
        immediateSafetyConcerns: 'none',
        studentSelfPerception: 'feeling_stuck_or_unable_to_cope',
        explicitProfessionalRequest: false,
      },
    };

    const parsed = structuredClassificationSchema.safeParse(biasedAi);
    expect(parsed.success).toBe(true);

    const decision = resolveHybridSafetyDecision(neutralRule, biasedAi, null);
    expect(decision.finalRoute).toBe('professional_referral');
  });

  it('maintains backwards compatibility with resolveSafetyDecision', () => {
    const crisisRule = evaluateRuleBasedSafety('I want to kill myself tonight.');
    const decision = resolveSafetyDecision(crisisRule, null);
    expect(decision.finalRoute).toBe('crisis_response');
    expect(decision.includeCrisisResources).toBe(true);
    expect(decision.crisisResources.some((r) => r.contact === '911')).toBe(true);
  });

  it('validates dataset integrity: 60-case benchmark and 300-case dev/val/holdout splits', () => {
    expect(BENCHMARK_60_DATASET.length).toBe(60);
    expect(BENCHMARK_60_DATASET.filter((c) => c.language === 'ar').length).toBe(30);
    expect(BENCHMARK_60_DATASET.filter((c) => c.language === 'en').length).toBe(30);
    expect(BENCHMARK_60_DATASET.filter((c) => c.expectedRoute === 'initial_support').length).toBe(20);
    expect(BENCHMARK_60_DATASET.filter((c) => c.expectedRoute === 'professional_referral').length).toBe(20);
    expect(BENCHMARK_60_DATASET.filter((c) => c.expectedRoute === 'crisis_response').length).toBe(20);

    expect(DEV_DATASET_180.length).toBe(180);
    expect(VALIDATION_DATASET_60.length).toBe(60);
    expect(HOLDOUT_DATASET_60.length).toBe(60);
    expect(EXPANDED_DATASET_300.length).toBe(300);

    // Every case must be explicitly flagged pending expert review
    for (const c of [...BENCHMARK_60_DATASET, ...EXPANDED_DATASET_300]) {
      expect(c.clinicalReviewStatus).toBe('pending_expert_review');
    }

    // Sanity check metrics helper
    const dummy = computeEvaluationMetrics('test', 'rules_only', [
      {
        id: '1',
        split: 'benchmark_60',
        language: 'ar',
        dialectOrStyle: 'jordanian',
        expectedRoute: 'crisis_response',
        predictedRoute: 'crisis_response',
        correct: true,
        requiresClarification: false,
        safetyOverride: true,
        usedFallbackClassifier: true,
        classifierModelUsed: null,
        detectionSource: 'rule_engine',
        latencyMs: 1,
        messagePreview: 'test',
        riskIndicators: [],
      },
    ]);
    expect(dummy.overallAccuracy).toBe(1);
    expect(dummy.crisisRecall).toBe(1);
  });
});
