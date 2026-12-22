import { SensFinderAnalysis } from '../algorithms/SensFinder';
import { RunTelemetry } from '../types';

/**
 * Renders the flagship Sensitivity Finder Performance vs cm/360 SVG Chart:
 * Gaussian-weighted regression curve, confidence uncertainty band, weighted scatter points,
 * optimal peak vertical guide, and next-round sample target indicator.
 */
export function renderSensFinderChart(
  analysis: SensFinderAnalysis,
  minCm: number,
  maxCm: number,
  metricLabel: string,
  metricKey:
    | 'composite'
    | 'score'
    | 'accuracy'
    | 'pathDeviationDeg'
    | 'overshootPct'
    | 'undershootPct'
    | 'smoothnessPct'
    | 'avgTtkMs'
): string {
  const W = 720;
  const H = 285;
  const pad = { top: 24, right: 24, bottom: 38, left: 52 };
  const plotW = W - pad.left - pad.right;
  const plotH = H - pad.top - pad.bottom;

  if (analysis.curve.length === 0) {
    return `
      <div class="empty-chart">
        <div class="empty-chart-title">Awaiting Calibration Telemetry</div>
        <div class="empty-chart-sub">Play at least 1 Sensitivity Finder round to generate your performance curve across ${minCm}–${maxCm} cm/360.</div>
      </div>
    `;
  }

  const getPointVal = (rp: SensFinderAnalysis['roundPoints'][number]) =>
    metricKey === 'composite' ? rp.composite : rp.round[metricKey];

  const allVals = [
    ...analysis.curve.map((c) => c.upper),
    ...analysis.curve.map((c) => c.lower),
    ...analysis.roundPoints.map(getPointVal),
  ];
  const rawMin = Math.min(...allVals);
  const rawMax = Math.max(...allVals);
  const yPad = Math.max(2, (rawMax - rawMin) * 0.14);
  const yMin = Math.max(0, rawMin - yPad);
  const yMax = rawMax + yPad;

  const xScale = (cm: number) => pad.left + ((cm - minCm) / Math.max(1, maxCm - minCm)) * plotW;
  const yScale = (v: number) => pad.top + plotH - ((v - yMin) / Math.max(0.01, yMax - yMin)) * plotH;

  // Gridlines
  const yTicks = 4;
  let gridSvg = '';
  for (let i = 0; i <= yTicks; i++) {
    const val = yMin + ((yMax - yMin) * i) / yTicks;
    const y = yScale(val);
    gridSvg += `<line x1="${pad.left}" y1="${y.toFixed(1)}" x2="${W - pad.right}" y2="${y.toFixed(1)}" stroke="rgba(148,163,184,0.12)" stroke-dasharray="3 4" />`;
    gridSvg += `<text x="${pad.left - 8}" y="${(y + 4).toFixed(1)}" text-anchor="end" fill="#7B8798" font-size="11" font-family="ui-monospace, monospace">${val.toFixed(val > 50 ? 0 : 1)}</text>`;
  }

  const xTicks = 6;
  for (let i = 0; i <= xTicks; i++) {
    const cm = minCm + ((maxCm - minCm) * i) / xTicks;
    const x = xScale(cm);
    gridSvg += `<line x1="${x.toFixed(1)}" y1="${pad.top}" x2="${x.toFixed(1)}" y2="${H - pad.bottom}" stroke="rgba(148,163,184,0.08)" />`;
    gridSvg += `<text x="${x.toFixed(1)}" y="${H - 14}" text-anchor="middle" fill="#7B8798" font-size="11" font-family="ui-monospace, monospace">${cm.toFixed(0)} cm</text>`;
  }

  // Confidence band polygon
  const upperPath = analysis.curve.map((c) => `${xScale(c.cm360).toFixed(1)},${yScale(c.upper).toFixed(1)}`).join(' ');
  const lowerPath = [...analysis.curve]
    .reverse()
    .map((c) => `${xScale(c.cm360).toFixed(1)},${yScale(c.lower).toFixed(1)}`)
    .join(' ');
  const bandPoly = `<polygon points="${upperPath} ${lowerPath}" fill="rgba(255, 90, 31, 0.13)" />`;

  // Main curve path
  const linePath = analysis.curve
    .map((c, i) => `${i === 0 ? 'M' : 'L'} ${xScale(c.cm360).toFixed(1)} ${yScale(c.value).toFixed(1)}`)
    .join(' ');

  // Optimal vertical marker
  const optX = xScale(analysis.optimalCm360);
  const nextX = xScale(analysis.recommendedNextCm360);

  // Scatter points sized/shaded by recency data falloff weight
  const dotsSvg = analysis.roundPoints
    .map((rp) => {
      const cx = xScale(rp.round.cm360);
      const cy = yScale(getPointVal(rp));
      const r = 3.5 + rp.weight * 2.5;
      const opacity = (0.38 + rp.weight * 0.62).toFixed(2);
      return `
        <g class="chart-dot">
          <circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${r.toFixed(1)}" fill="#00D1FF" fill-opacity="${opacity}" stroke="#090B0E" stroke-width="1.5">
            <title>${rp.round.scenarioName} | ${rp.round.cm360} cm/360 | ${metricLabel}: ${getPointVal(rp)} | Weight: ${(rp.weight * 100).toFixed(0)}%</title>
          </circle>
        </g>
      `;
    })
    .join('');

  return `
    <svg viewBox="0 0 ${W} ${H}" class="svg-chart" role="img" aria-label="Sensitivity Finder ${metricLabel} curve">
      <defs>
        <linearGradient id="carbonCurveGrad" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stop-color="#FF7A3D" />
          <stop offset="50%" stop-color="#FF5A1F" />
          <stop offset="100%" stop-color="#FF7A3D" />
        </linearGradient>
      </defs>
      ${gridSvg}
      ${bandPoly}
      <line x1="${nextX.toFixed(1)}" y1="${pad.top}" x2="${nextX.toFixed(1)}" y2="${H - pad.bottom}" stroke="#00D1FF" stroke-width="1.2" stroke-dasharray="4 4" opacity="0.65" />
      <text x="${Math.min(W - 60, Math.max(pad.left + 44, nextX)).toFixed(1)}" y="${H - pad.bottom - 6}" text-anchor="middle" fill="#00D1FF" font-size="10" font-family="ui-monospace, monospace">NEXT: ${analysis.recommendedNextCm360}cm</text>
      <line x1="${optX.toFixed(1)}" y1="${pad.top}" x2="${optX.toFixed(1)}" y2="${H - pad.bottom}" stroke="#18C964" stroke-width="1.8" />
      <rect x="${Math.min(W - 118, Math.max(pad.left, optX - 54)).toFixed(1)}" y="4" width="108" height="18" rx="3" fill="#18C964" />
      <text x="${Math.min(W - 64, Math.max(pad.left + 54, optX)).toFixed(1)}" y="16" text-anchor="middle" fill="#06120B" font-size="10.5" font-weight="700" font-family="ui-monospace, monospace">OPT ${analysis.optimalCm360} cm</text>
      <path d="${linePath}" fill="none" stroke="url(#carbonCurveGrad)" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round" />
      ${dotsSvg}
      <text x="${W - pad.right}" y="${H - 3}" text-anchor="end" fill="#5A6678" font-size="10" font-family="ui-monospace, monospace">cm / 360° (Lower = Faster · Higher = Slower)</text>
    </svg>
  `;
}

/**
 * Dashboard Overall Improvement Sparkline Chart across recent runs.
 */
export function renderImprovementChart(runs: RunTelemetry[]): string {
  const recent = [...runs].slice(0, 14).reverse();
  const W = 560;
  const H = 180;
  const pad = { top: 18, right: 16, bottom: 28, left: 42 };
  const plotW = W - pad.left - pad.right;
  const plotH = H - pad.top - pad.bottom;

  if (recent.length < 2) {
    return `<div class="empty-chart"><div class="empty-chart-title">Complete 2+ runs to unlock trend analytics</div></div>`;
  }

  const accVals = recent.map((r) => r.accuracy);
  const smoothVals = recent.map((r) => r.smoothnessPct);
  const effVals = recent.map((r) => r.efficiencyPct);

  const xScale = (i: number) => pad.left + (i / Math.max(1, recent.length - 1)) * plotW;
  const yScale = (v: number) => pad.top + plotH - ((Math.max(40, Math.min(100, v)) - 40) / 60) * plotH;

  const mkPath = (vals: number[]) =>
    vals.map((v, i) => `${i === 0 ? 'M' : 'L'} ${xScale(i).toFixed(1)} ${yScale(v).toFixed(1)}`).join(' ');

  let grid = '';
  for (const pct of [50, 75, 100]) {
    const y = yScale(pct);
    grid += `<line x1="${pad.left}" y1="${y.toFixed(1)}" x2="${W - pad.right}" y2="${y.toFixed(1)}" stroke="rgba(148,163,184,0.12)" stroke-dasharray="3 4" />`;
    grid += `<text x="${pad.left - 8}" y="${(y + 4).toFixed(1)}" text-anchor="end" fill="#7B8798" font-size="10.5" font-family="ui-monospace, monospace">${pct}%</text>`;
  }

  const areaAcc = `${mkPath(accVals)} L ${xScale(recent.length - 1).toFixed(1)} ${(H - pad.bottom).toFixed(1)} L ${xScale(0).toFixed(1)} ${(H - pad.bottom).toFixed(1)} Z`;

  return `
    <svg viewBox="0 0 ${W} ${H}" class="svg-chart" role="img" aria-label="Overall aim improvement trend">
      ${grid}
      <path d="${areaAcc}" fill="rgba(255, 90, 31, 0.09)" />
      <path d="${mkPath(accVals)}" fill="none" stroke="#FF5A1F" stroke-width="2.2" />
      <path d="${mkPath(smoothVals)}" fill="none" stroke="#00D1FF" stroke-width="2" />
      <path d="${mkPath(effVals)}" fill="none" stroke="#18C964" stroke-width="1.8" stroke-dasharray="4 3" />
      ${recent
        .map(
          (r, i) =>
            `<circle cx="${xScale(i).toFixed(1)}" cy="${yScale(r.accuracy).toFixed(1)}" r="3" fill="#FF5A1F"><title>${r.scenarioName}: Acc ${r.accuracy}% · Smooth ${r.smoothnessPct}% · Eff ${r.efficiencyPct}%</title></circle>`
        )
        .join('')}
      <text x="${pad.left}" y="${H - 8}" fill="#7B8798" font-size="10" font-family="ui-monospace, monospace">Oldest</text>
      <text x="${W - pad.right}" y="${H - 8}" text-anchor="end" fill="#7B8798" font-size="10" font-family="ui-monospace, monospace">Latest Run</text>
    </svg>
  `;
}

/**
 * Renders the compact 5-axis Aim Diagnostic Radar SVG for Analysis Space.
 */
export function renderDiagnosticRadar(run: RunTelemetry): string {
  const axes = [
    { label: 'Accuracy', val: run.accuracy },
    { label: 'Smoothness', val: run.smoothnessPct },
    { label: 'Efficiency', val: run.efficiencyPct },
    { label: 'Pathing', val: Math.max(15, Math.min(100, 100 - run.pathDeviationDeg * 22)) },
    { label: 'Stopping', val: Math.max(15, Math.min(100, 100 - (run.overshootPct + run.undershootPct) * 1.15)) },
  ];

  const cx = 135;
  const cy = 115;
  const R = 76;

  const pt = (idx: number, frac: number) => {
    const a = -Math.PI / 2 + (idx * Math.PI * 2) / axes.length;
    return [cx + Math.cos(a) * R * frac, cy + Math.sin(a) * R * frac];
  };

  let rings = '';
  for (const r of [0.33, 0.66, 1]) {
    const poly = axes.map((_, i) => pt(i, r).map((v) => v.toFixed(1)).join(',')).join(' ');
    rings += `<polygon points="${poly}" fill="none" stroke="rgba(148,163,184,0.16)" stroke-width="1" />`;
  }

  let spokes = '';
  axes.forEach((ax, i) => {
    const [x, y] = pt(i, 1);
    const [lx, ly] = pt(i, 1.24);
    spokes += `<line x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" stroke="rgba(148,163,184,0.14)" />`;
    spokes += `<text x="${lx.toFixed(1)}" y="${(ly + 3).toFixed(1)}" text-anchor="middle" fill="#A0AEC0" font-size="10.5" font-weight="600">${ax.label}</text>`;
  });

  const dataPoly = axes
    .map((ax, i) => pt(i, Math.max(0.1, Math.min(1, ax.val / 100))).map((v) => v.toFixed(1)).join(','))
    .join(' ');

  return `
    <svg viewBox="0 0 270 230" class="svg-radar" role="img" aria-label="Aim mechanics radar breakdown">
      ${rings}
      ${spokes}
      <polygon points="${dataPoly}" fill="rgba(0, 209, 255, 0.2)" stroke="#00D1FF" stroke-width="2" />
      ${axes
        .map((ax, i) => {
          const [x, y] = pt(i, Math.max(0.1, Math.min(1, ax.val / 100)));
          return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3.5" fill="#FF5A1F" />`;
        })
        .join('')}
    </svg>
  `;
}
