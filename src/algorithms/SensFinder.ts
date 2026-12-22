import { FormulaPreset, SensFinderProfile, SensFinderRound } from '../types';

export const FORMULA_PRESETS: Record<
  Exclude<FormulaPreset, 'custom'>,
  { label: string; formula: string; description: string }
> = {
  balanced: {
    label: 'Balanced (Default)',
    formula: 'score * 0.35 + accuracy * 0.25 + smoothness * 0.15 - deviation * 0.15 - overshoot * 0.10',
    description: 'Equal balance of speed, accuracy, stability, and clean pathing.',
  },
  tacfps: {
    label: 'Tactical FPS (Precision)',
    formula: 'score * 0.30 + accuracy * 0.30 - deviation * 0.20 - overshoot * 0.12 - undershoot * 0.08',
    description: 'Heavily rewards first-shot accuracy, straight flicks, and stopping control.',
  },
  tracking: {
    label: 'Tracking & Arena',
    formula: 'score * 0.25 + smoothness * 0.35 + accuracy * 0.25 - deviation * 0.15',
    description: 'Prioritizes micro-jitter elimination and steady angular velocity.',
  },
  speed: {
    label: 'Speed & Switching',
    formula: 'score * 0.45 + efficiency * 0.25 - ttk * 0.20 - overshoot * 0.10',
    description: 'Optimizes raw acquisition speed and transition efficiency.',
  },
};

export interface CurvePoint {
  cm360: number;
  value: number;
  upper: number;
  lower: number;
}

export interface SensFinderWarning {
  severity: 'info' | 'warn';
  title: string;
  detail: string;
}

export interface SensFinderAnalysis {
  optimalCm360: number;
  confidencePct: number;
  recommendedNextCm360: number;
  curve: CurvePoint[];
  roundPoints: { round: SensFinderRound; composite: number; weight: number }[];
  scenarioBreakdown: {
    scenarioId: string;
    scenarioName: string;
    rounds: number;
    bestCm360: number;
    avgScore: number;
    avgAccuracy: number;
  }[];
  warnings: SensFinderWarning[];
  formulaError: string | null;
}

/**
 * Safe mathematical expression evaluator (no eval/Function) supporting +, -, *, /, parentheses,
 * and normalized metric variables: score, accuracy, deviation, overshoot, undershoot, smoothness, ttk, efficiency.
 */
export function evaluateFormula(
  expression: string,
  vars: Record<string, number>
): { value: number; error: string | null } {
  const tokens: string[] = [];
  const cleaned = expression.trim().toLowerCase();
  if (!cleaned) return { value: 0, error: 'Formula cannot be empty' };

  const regex = /\s*([a-z_]+|\d+(?:\.\d+)?|[+\-*/()])\s*/gy;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(cleaned)) !== null) {
    tokens.push(match[1]);
    lastIndex = regex.lastIndex;
  }
  if (lastIndex !== cleaned.length) {
    return { value: 0, error: `Unexpected character near "${cleaned.slice(lastIndex, lastIndex + 8)}"` };
  }

  let pos = 0;
  const peek = () => tokens[pos];
  const consume = () => tokens[pos++];

  const parseExpr = (): number => {
    let left = parseTerm();
    while (peek() === '+' || peek() === '-') {
      const op = consume();
      const right = parseTerm();
      left = op === '+' ? left + right : left - right;
    }
    return left;
  };

  const parseTerm = (): number => {
    let left = parseFactor();
    while (peek() === '*' || peek() === '/') {
      const op = consume();
      const right = parseFactor();
      left = op === '*' ? left * right : right === 0 ? left : left / right;
    }
    return left;
  };

  const parseFactor = (): number => {
    if (peek() === '-') {
      consume();
      return -parseFactor();
    }
    if (peek() === '+') {
      consume();
      return parseFactor();
    }
    if (peek() === '(') {
      consume();
      const val = parseExpr();
      if (peek() !== ')') throw new Error('Missing closing parenthesis');
      consume();
      return val;
    }
    const tok = consume();
    if (!tok) throw new Error('Unexpected end of expression');
    if (/^\d/.test(tok)) return parseFloat(tok);
    if (tok in vars) return vars[tok];
    throw new Error(`Unknown metric "${tok}"`);
  };

  try {
    const val = parseExpr();
    if (pos < tokens.length) return { value: 0, error: `Unexpected token "${tokens[pos]}"` };
    if (!Number.isFinite(val)) return { value: 0, error: 'Formula evaluated to non-finite number' };
    return { value: val, error: null };
  } catch (err) {
    return { value: 0, error: err instanceof Error ? err.message : 'Invalid formula' };
  }
}

export function getActiveFormula(profile: SensFinderProfile): string {
  if (profile.formulaPreset === 'custom') return profile.customFormula;
  return FORMULA_PRESETS[profile.formulaPreset].formula;
}

/**
 * Reverse-engineered CARBON / Oblivity v1.6+ Sensitivity Finder Engine:
 * 1. Normalizes per-scenario metrics (z-score / min-max within each scenario so different score scales compare fairly)
 * 2. Applies custom user formula
 * 3. Applies exponential data falloff so recent rounds outweigh older warmup runs
 * 4. Runs Gaussian kernel weighted regression across [minCm360, maxCm360]
 * 5. Chooses next test sensitivity via exploration + exploitation around the current optimum
 */
export function analyzeSensFinderProfile(
  profile: SensFinderProfile,
  metricKey:
    | 'composite'
    | 'score'
    | 'accuracy'
    | 'pathDeviationDeg'
    | 'overshootPct'
    | 'undershootPct'
    | 'smoothnessPct'
    | 'avgTtkMs' = 'composite'
): SensFinderAnalysis {
  const rounds = [...profile.rounds].sort((a, b) => a.timestamp - b.timestamp);
  const formulaStr = getActiveFormula(profile);
  const warnings: SensFinderWarning[] = [];

  if (rounds.length === 0) {
    const mid = Number(((profile.minCm360 + profile.maxCm360) / 2).toFixed(1));
    warnings.push({
      severity: 'info',
      title: 'No calibration rounds recorded yet',
      detail: 'Start your first Sensitivity Finder round to begin scanning your playable cm/360 range.',
    });
    return {
      optimalCm360: mid,
      confidencePct: 0,
      recommendedNextCm360: Number((profile.minCm360 + (profile.maxCm360 - profile.minCm360) * 0.35).toFixed(1)),
      curve: [],
      roundPoints: [],
      scenarioBreakdown: [],
      warnings,
      formulaError: null,
    };
  }

  // Per-scenario normalization stats so different scenarios combine cleanly
  const byScen = new Map<string, SensFinderRound[]>();
  for (const r of rounds) {
    const arr = byScen.get(r.scenarioId) || [];
    arr.push(r);
    byScen.set(r.scenarioId, arr);
  }

  const scenStats = new Map<string, { maxScore: number; minScore: number }>();
  for (const [sid, list] of byScen.entries()) {
    const scores = list.map((r) => r.score);
    scenStats.set(sid, {
      maxScore: Math.max(...scores, 1),
      minScore: Math.min(...scores, 0),
    });
  }

  let formulaError: string | null = null;
  const roundPoints = rounds.map((round, idx) => {
    const age = rounds.length - 1 - idx; // 0 = newest
    const weight = Math.exp(-profile.dataFalloff * age);
    const stat = scenStats.get(round.scenarioId)!;
    const scoreSpan = Math.max(100, stat.maxScore - stat.minScore);
    const normScore =
      byScen.get(round.scenarioId)!.length > 1
        ? 50 + ((round.score - stat.minScore) / scoreSpan) * 50
        : Math.min(100, (round.score / 3200) * 100);

    const vars: Record<string, number> = {
      score: normScore,
      accuracy: round.accuracy,
      deviation: Math.min(100, round.pathDeviationDeg * 24),
      overshoot: round.overshootPct,
      undershoot: round.undershootPct,
      smoothness: round.smoothnessPct,
      ttk: Math.min(100, (round.avgTtkMs / 650) * 100),
      efficiency: round.efficiencyPct,
    };

    const res = evaluateFormula(formulaStr, vars);
    if (res.error) formulaError = res.error;
    // Rescale composite cleanly to ~0-100 visual range
    const composite = Number(Math.max(0, Math.min(120, res.value + 25)).toFixed(2));
    return { round, composite, weight };
  });

  // Value accessor for chart curve
  const getVal = (rp: { round: SensFinderRound; composite: number }): number => {
    if (metricKey === 'composite') return rp.composite;
    return rp.round[metricKey];
  };

  // Gaussian kernel regression across [minCm360, maxCm360]
  const span = Math.max(6, profile.maxCm360 - profile.minCm360);
  const bandwidth = Math.max(2.6, span * (rounds.length < 8 ? 0.18 : 0.13));
  const steps = 64;
  const curve: CurvePoint[] = [];

  let bestCompVal = -Infinity;
  let optimalCm360 = (profile.minCm360 + profile.maxCm360) / 2;

  for (let i = 0; i <= steps; i++) {
    const x = profile.minCm360 + (span * i) / steps;
    let wSum = 0;
    let ySum = 0;
    let compSum = 0;

    for (const rp of roundPoints) {
      const d = (x - rp.round.cm360) / bandwidth;
      const k = Math.exp(-0.5 * d * d) * rp.weight;
      wSum += k;
      ySum += k * getVal(rp);
      compSum += k * rp.composite;
    }

    const meanY = wSum > 1e-6 ? ySum / wSum : 0;
    const meanComp = wSum > 1e-6 ? compSum / wSum : 0;

    // Weighted variance for confidence band
    let varSum = 0;
    for (const rp of roundPoints) {
      const d = (x - rp.round.cm360) / bandwidth;
      const k = Math.exp(-0.5 * d * d) * rp.weight;
      const diff = getVal(rp) - meanY;
      varSum += k * diff * diff;
    }
    const std = wSum > 1e-6 ? Math.sqrt(varSum / wSum) : 4;
    const uncertainty = Math.max(1.2, std * (0.65 / Math.sqrt(Math.max(0.5, wSum))));

    curve.push({
      cm360: Number(x.toFixed(2)),
      value: Number(meanY.toFixed(2)),
      upper: Number((meanY + uncertainty).toFixed(2)),
      lower: Number(Math.max(0, meanY - uncertainty).toFixed(2)),
    });

    if (meanComp > bestCompVal) {
      bestCompVal = meanComp;
      optimalCm360 = x;
    }
  }

  optimalCm360 = Number(optimalCm360.toFixed(2));

  // Confidence score: combines sample count, range coverage, and scenario balance
  const uniqueScens = byScen.size;
  const countFactor = Math.min(1, rounds.length / 18);
  const testedMin = Math.min(...rounds.map((r) => r.cm360));
  const testedMax = Math.max(...rounds.map((r) => r.cm360));
  const coverageFactor = Math.min(1, (testedMax - testedMin) / (span * 0.65));
  const diversityFactor = Math.min(1, uniqueScens / Math.min(3, Math.max(1, profile.scenarioIds.length)));
  const confidencePct = Math.round((countFactor * 0.55 + coverageFactor * 0.25 + diversityFactor * 0.2) * 100);

  // Adaptive Next Sensitivity Sampler:
  // Early rounds (< 7): cover largest untested gap in [min, max]
  // Later rounds: alternate between refining near optimalCm360 (+/- 12%) and checking gaps
  let recommendedNextCm360 = optimalCm360;
  if (rounds.length < 7 || rounds.length % 3 === 0) {
    const sortedCms = [profile.minCm360, ...rounds.map((r) => r.cm360).sort((a, b) => a - b), profile.maxCm360];
    let maxGap = 0;
    let gapMid = optimalCm360;
    for (let i = 1; i < sortedCms.length; i++) {
      const gap = sortedCms[i] - sortedCms[i - 1];
      if (gap > maxGap) {
        maxGap = gap;
        gapMid = (sortedCms[i] + sortedCms[i - 1]) / 2;
      }
    }
    recommendedNextCm360 = Number(gapMid.toFixed(1));
  } else {
    const offsetSign = rounds.length % 2 === 0 ? 1 : -1;
    const stepFrac = Math.max(0.04, 0.14 - rounds.length * 0.005);
    const candidate = optimalCm360 + offsetSign * span * stepFrac;
    recommendedNextCm360 = Number(Math.max(profile.minCm360, Math.min(profile.maxCm360, candidate)).toFixed(1));
  }

  // Diagnostic warnings (reverse-engineered from Oblivity patch notes)
  if (rounds.length < 8) {
    warnings.push({
      severity: 'info',
      title: 'Early Calibration Phase',
      detail: `Play at least ${8 - rounds.length} more rounds so CARBON can separate true muscle-memory comfort from warmup noise.`,
    });
  }
  const counts = Array.from(byScen.values()).map((a) => a.length);
  if (counts.length > 1 && Math.max(...counts) - Math.min(...counts) >= 3) {
    warnings.push({
      severity: 'warn',
      title: 'Unequal Scenario Distribution',
      detail: 'Rounds are spread unequally across scenarios. Play your under-tested scenarios to prevent bias.',
    });
  }
  if (rounds.some((r) => r.scenarioId === 'gridshot-reflex')) {
    warnings.push({
      severity: 'warn',
      title: 'Unsuitable Scenario Detected (Gridshot)',
      detail: 'Large-target scenarios like Gridshot inflate high-sensitivity scores. Prefer Boxed Microflicks or Sixshot.',
    });
  }

  // Scenario breakdown widget data
  const scenarioBreakdown = Array.from(byScen.entries()).map(([scenarioId, list]) => {
    const best = list.reduce((a, b) => (b.score > a.score ? b : a), list[0]);
    return {
      scenarioId,
      scenarioName: list[0].scenarioName,
      rounds: list.length,
      bestCm360: best.cm360,
      avgScore: Math.round(list.reduce((s, x) => s + x.score, 0) / list.length),
      avgAccuracy: Number((list.reduce((s, x) => s + x.accuracy, 0) / list.length).toFixed(1)),
    };
  });

  return {
    optimalCm360,
    confidencePct,
    recommendedNextCm360,
    curve,
    roundPoints,
    scenarioBreakdown,
    warnings,
    formulaError,
  };
}
