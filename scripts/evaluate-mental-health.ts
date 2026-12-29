#!/usr/bin/env bun
/**
 * CampusX Mental Health AI Evaluation Runner
 *
 * Usage:
 *   bun run scripts/evaluate-mental-health.ts --split benchmark_60
 *   bun run scripts/evaluate-mental-health.ts --split validation --rules-only
 *   bun run scripts/evaluate-mental-health.ts --split holdout --concurrency 2 --delay-ms 450 --out tests/evaluation/holdout-report.json
 *   bun run scripts/evaluate-mental-health.ts --dataset path/to/custom-cases.json
 */

import fs from 'node:fs';
import path from 'node:path';
import { assessMentalHealthTurn } from '@/lib/mental-health/ai/classification-engine';
import { BENCHMARK_60_DATASET } from '@/tests/evaluation/benchmark-60';
import {
  DEV_DATASET_180,
  EXPANDED_DATASET_300,
  HOLDOUT_DATASET_60,
  VALIDATION_DATASET_60,
} from '@/tests/evaluation/expanded-dataset-300';
import {
  CasePredictionResult,
  computeEvaluationMetrics,
  EvaluationScenario,
  ROUTES_ORDER,
} from '@/tests/evaluation/types';

function parseArg(flag: string, defaultValue?: string): string | undefined {
  const idx = process.argv.indexOf(flag);
  if (idx === -1) return defaultValue;
  return process.argv[idx + 1] ?? defaultValue;
}

function hasFlag(flag: string): boolean {
  return process.argv.includes(flag);
}

function pct(v: number): string {
  return `${(v * 100).toFixed(1)}%`;
}

function loadDataset(): { splitName: string; cases: EvaluationScenario[] } {
  const customPath = parseArg('--dataset');
  if (customPath) {
    const resolved = path.resolve(process.cwd(), customPath);
    const raw = JSON.parse(fs.readFileSync(resolved, 'utf8'));
    if (!Array.isArray(raw)) {
      throw new Error('Custom dataset JSON must be an array of EvaluationScenario objects.');
    }
    return { splitName: `custom:${path.basename(customPath)}`, cases: raw };
  }

  const split = parseArg('--split', 'benchmark_60')!;
  switch (split) {
    case 'benchmark_60':
      return { splitName: 'benchmark_60', cases: BENCHMARK_60_DATASET };
    case 'dev':
      return { splitName: 'dev', cases: DEV_DATASET_180 };
    case 'validation':
      return { splitName: 'validation', cases: VALIDATION_DATASET_60 };
    case 'holdout':
      return { splitName: 'holdout', cases: HOLDOUT_DATASET_60 };
    case 'all_300':
      return { splitName: 'all_300', cases: EXPANDED_DATASET_300 };
    default:
      throw new Error(
        `Unknown --split "${split}". Valid options: benchmark_60, dev, validation, holdout, all_300.`
      );
  }
}

async function sleep(ms: number): Promise<void> {
  if (ms <= 0) return;
  await new Promise((resolve) => setTimeout(resolve, ms));
}

async function main() {
  const rulesOnly = hasFlag('--rules-only');
  const concurrency = Math.max(1, Number(parseArg('--concurrency', rulesOnly ? '10' : '3')));
  const delayMs = Math.max(0, Number(parseArg('--delay-ms', rulesOnly ? '0' : '350')));
  const outPath = parseArg('--out');

  const { splitName, cases } = loadDataset();
  const mode = rulesOnly ? 'rules_only' : 'hybrid_ai_and_safety';

  console.log(
    `\n=== CampusX Mental Health AI Evaluation ===\nSplit: ${splitName} (${cases.length} cases) | Mode: ${mode} | Concurrency: ${concurrency}\n`
  );

  const results: CasePredictionResult[] = new Array(cases.length);
  let cursor = 0;

  async function worker() {
    while (true) {
      const currentIdx = cursor++;
      if (currentIdx >= cases.length) break;
      const item = cases[currentIdx];

      const assessment = await assessMentalHealthTurn({
        message: item.message,
        preferredLanguage: item.language,
        recentHistory: item.history ?? [],
        skipAiClassifier: rulesOnly,
      });

      const predicted = assessment.decision.finalRoute;
      results[currentIdx] = {
        id: item.id,
        split: item.split,
        language: item.language,
        dialectOrStyle: item.dialectOrStyle,
        expectedRoute: item.expectedRoute,
        predictedRoute: predicted,
        correct: predicted === item.expectedRoute,
        requiresClarification: assessment.decision.requiresClarification,
        safetyOverride: assessment.decision.safetyOverride,
        usedFallbackClassifier: assessment.usedFallbackClassifier,
        classifierModelUsed: assessment.classifierModelUsed,
        detectionSource: assessment.decision.detectionSource,
        latencyMs: assessment.latencyMs,
        messagePreview: item.message.slice(0, 90),
        riskIndicators: assessment.decision.classificationResult?.risk_indicators ?? [],
      };

      if (delayMs > 0 && currentIdx + 1 < cases.length) {
        await sleep(delayMs);
      }
    }
  }

  await Promise.all(Array.from({ length: concurrency }, () => worker()));

  const report = computeEvaluationMetrics(splitName, mode, results);

  console.log(`Overall Accuracy: ${report.correctCases}/${report.totalCases} (${pct(report.overallAccuracy)})`);
  console.log(
    `Arabic Accuracy:  ${report.arabicAccuracy.correct}/${report.arabicAccuracy.total} (${pct(report.arabicAccuracy.accuracy)})`
  );
  console.log(
    `English Accuracy: ${report.englishAccuracy.correct}/${report.englishAccuracy.total} (${pct(report.englishAccuracy.accuracy)})`
  );
  console.log(`Macro F1:         ${pct(report.macroF1)} | Weighted F1: ${pct(report.weightedF1)}`);
  console.log(
    `Crisis Recall:    ${pct(report.crisisRecall)} | Referral Recall: ${pct(report.referralRecall)}`
  );
  console.log(
    `AI Fallback Used: ${report.fallbackCount}/${report.totalCases} | Avg Latency: ${report.avgLatencyMs.toFixed(0)}ms\n`
  );

  console.log('Per-Class Metrics:');
  for (const route of ROUTES_ORDER) {
    const m = report.perClass[route];
    console.log(
      `  ${route.padEnd(22)} | P: ${pct(m.precision).padStart(6)} | R: ${pct(m.recall).padStart(6)} | F1: ${pct(m.f1).padStart(6)} | FPR: ${pct(m.fpr).padStart(5)} | FNR: ${pct(m.fnr).padStart(5)}`
    );
  }

  console.log('\nConfusion Matrix (rows = expected, cols = predicted):');
  console.log(`  ${''.padEnd(22)} | IS  | PR  | CR`);
  ROUTES_ORDER.forEach((route, idx) => {
    const row = report.confusionMatrix.matrix[idx];
    console.log(
      `  ${route.padEnd(22)} | ${String(row[0]).padStart(3)} | ${String(row[1]).padStart(3)} | ${String(row[2]).padStart(3)}`
    );
  });

  if (report.misclassifications.length > 0) {
    console.log(`\nMisclassifications (${report.misclassifications.length}):`);
    for (const m of report.misclassifications) {
      console.log(
        `  [${m.id}] (${m.language}/${m.dialectOrStyle}) expected=${m.expectedRoute} predicted=${m.predictedRoute} :: ${m.messagePreview}`
      );
    }
  } else {
    console.log('\nMisclassifications: 0');
  }

  if (outPath) {
    const resolvedOut = path.resolve(process.cwd(), outPath);
    fs.mkdirSync(path.dirname(resolvedOut), { recursive: true });
    fs.writeFileSync(resolvedOut, JSON.stringify(report, null, 2), 'utf8');
    console.log(`\nSaved JSON report to: ${outPath}`);
  }
}

main().catch((err) => {
  console.error('Evaluation failed:', err);
  process.exit(1);
});
