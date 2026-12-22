import { store } from '../state/store';
import {
  analyzeSensFinderProfile,
  FORMULA_PRESETS,
  getActiveFormula,
} from '../algorithms/SensFinder';
import { cm360ToGameSens, GAME_PRESETS, getGameById } from '../data/games';
import { FormulaPreset } from '../types';
import { renderSensFinderChart } from './charts';

type ChartMetricKey =
  | 'composite'
  | 'score'
  | 'accuracy'
  | 'pathDeviationDeg'
  | 'overshootPct'
  | 'undershootPct'
  | 'smoothnessPct'
  | 'avgTtkMs';

const METRIC_OPTIONS: { key: ChartMetricKey; label: string }[] = [
  { key: 'composite', label: 'Composite Performance' },
  { key: 'score', label: 'Raw Score' },
  { key: 'accuracy', label: 'Accuracy %' },
  { key: 'pathDeviationDeg', label: 'Path Deviation (°)' },
  { key: 'overshootPct', label: 'Overshoot %' },
  { key: 'undershootPct', label: 'Undershoot %' },
  { key: 'smoothnessPct', label: 'Smoothness %' },
  { key: 'avgTtkMs', label: 'Avg TTK (ms)' },
];

let selectedMetric: ChartMetricKey = 'composite';
let showNewProfileModal = false;

export function renderSensFinderView(
  container: HTMLElement,
  actions: {
    launchCalibrationRound: (scenarioId: string, cm360: number, profileId: string) => void;
    notify: (msg: string) => void;
  }
): void {
  const state = store.getState();
  const profile = store.getActiveProfile();
  const game = getGameById(profile.gameId);
  const analysis = analyzeSensFinderProfile(profile, selectedMetric);

  const optGameSens = cm360ToGameSens(analysis.optimalCm360, profile.gameId, profile.dpi);
  const nextGameSens = cm360ToGameSens(analysis.recommendedNextCm360, profile.gameId, profile.dpi);
  const nextScenarioId =
    profile.scenarioIds[profile.rounds.length % Math.max(1, profile.scenarioIds.length)] || 'boxed-microflicks';
  const nextScenario = store.getScenarioById(nextScenarioId);
  const activeMetricLabel = METRIC_OPTIONS.find((m) => m.key === selectedMetric)?.label || 'Composite Performance';

  container.innerHTML = `
    <div class="page-header">
      <div>
        <h1 class="page-title">Sensitivity Finder</h1>
        <p class="page-subtitle">Adaptive multi-round sensitivity scanner with Gaussian kernel regression, data falloff, and custom scoring formulas.</p>
      </div>
      <div class="row">
        <select class="select" id="sf-profile-select" style="width:auto;min-width:230px;">
          ${state.profiles
            .map(
              (p) =>
                `<option value="${p.id}" ${p.id === profile.id ? 'selected' : ''}>${p.name} (${p.rounds.length} rds)</option>`
            )
            .join('')}
        </select>
        <button class="btn" id="sf-new-profile-btn">+ New Profile</button>
        <button class="btn btn-primary" id="sf-play-next-btn">Play Next Round (${analysis.recommendedNextCm360} cm)</button>
      </div>
    </div>

    <div class="grid-4" style="margin-bottom: 16px;">
      <div class="kpi-card">
        <span class="kpi-label">Optimal ${game.name} Sens</span>
        <span class="kpi-value text-green">${optGameSens}</span>
        <span class="kpi-sub mono">${analysis.optimalCm360} cm/360° @ ${profile.dpi} DPI</span>
      </div>
      <div class="kpi-card">
        <span class="kpi-label">Next Test Sensitivity</span>
        <span class="kpi-value text-cyan">${nextGameSens}</span>
        <span class="kpi-sub mono">${analysis.recommendedNextCm360} cm/360° · ${nextScenario.name}</span>
      </div>
      <div class="kpi-card">
        <span class="kpi-label">Model Confidence</span>
        <span class="kpi-value text-orange">${analysis.confidencePct}%</span>
        <div class="progress-bar" style="margin-top:4px;"><div class="progress-fill" style="width:${analysis.confidencePct}%"></div></div>
      </div>
      <div class="kpi-card">
        <span class="kpi-label">Calibration Rounds</span>
        <span class="kpi-value">${profile.rounds.length}</span>
        <div class="row" style="margin-top:4px;">
          <button class="btn btn-sm btn-cyan" id="sf-apply-opt-btn">Apply to Trainer</button>
          <button class="btn btn-sm" id="sf-open-conv-btn">Convert</button>
        </div>
      </div>
    </div>

    ${
      analysis.warnings.length > 0
        ? `
      <div class="stack-sm" style="margin-bottom: 16px;">
        ${analysis.warnings
          .map(
            (w) => `
          <div class="notice ${w.severity === 'warn' ? 'notice-warn' : 'notice-info'}">
            <span class="badge ${w.severity === 'warn' ? 'badge-amber' : 'badge-cyan'}">${w.severity === 'warn' ? 'ADVISORY' : 'CALIBRATION'}</span>
            <div>
              <strong>${w.title}:</strong>
              <span style="color:var(--text-secondary);"> ${w.detail}</span>
            </div>
          </div>
        `
          )
          .join('')}
      </div>
    `
        : ''
    }

    <div class="grid-main-side" style="margin-bottom: 16px;">
      <div class="card stack-md">
        <div class="row-between">
          <div>
            <div class="card-title">Performance vs. Sensitivity Curve</div>
            <div style="font-size:12px;color:var(--text-muted);">Dot size reflects recency weight under Data Falloff (${profile.dataFalloff.toFixed(2)})</div>
          </div>
          <select class="select" id="sf-metric-select" style="width:auto;">
            ${METRIC_OPTIONS.map(
              (m) => `<option value="${m.key}" ${m.key === selectedMetric ? 'selected' : ''}>${m.label}</option>`
            ).join('')}
          </select>
        </div>
        ${renderSensFinderChart(analysis, profile.minCm360, profile.maxCm360, activeMetricLabel, selectedMetric)}
      </div>

      <div class="card stack-md">
        <div class="card-header" style="margin-bottom:0;">
          <span class="card-title">Algorithm &amp; Profile Configuration</span>
          <span class="badge badge-orange">${game.shortName}</span>
        </div>

        <div class="grid-2">
          <div class="field">
            <label>Min Range (cm/360) <span class="mono text-cyan">${profile.minCm360}</span></label>
            <input type="number" class="input mono" id="sf-min-cm" min="8" max="90" step="1" value="${profile.minCm360}" />
          </div>
          <div class="field">
            <label>Max Range (cm/360) <span class="mono text-cyan">${profile.maxCm360}</span></label>
            <input type="number" class="input mono" id="sf-max-cm" min="14" max="110" step="1" value="${profile.maxCm360}" />
          </div>
        </div>

        <div class="field">
          <label>Mouse DPI <span class="mono">${profile.dpi}</span></label>
          <input type="number" class="input mono" id="sf-dpi" min="100" max="12800" step="50" value="${profile.dpi}" />
        </div>

        <div class="field">
          <label>
            Data Falloff (Recency Decay)
            <span class="mono text-orange">${profile.dataFalloff.toFixed(2)}</span>
          </label>
          <input type="range" id="sf-falloff" min="0" max="0.35" step="0.01" value="${profile.dataFalloff}" />
          <span style="font-size:11.5px;color:var(--text-muted);">Higher falloff reduces weight of older warmup rounds so newer skill dominates.</span>
        </div>

        <div class="field">
          <label>Performance Formula Preset</label>
          <select class="select" id="sf-formula-preset">
            ${(Object.keys(FORMULA_PRESETS) as Exclude<FormulaPreset, 'custom'>[])
              .map(
                (k) =>
                  `<option value="${k}" ${profile.formulaPreset === k ? 'selected' : ''}>${FORMULA_PRESETS[k].label}</option>`
              )
              .join('')}
            <option value="custom" ${profile.formulaPreset === 'custom' ? 'selected' : ''}>Custom Formula</option>
          </select>
        </div>

        <div class="field">
          <label>Formula Expression <span class="mono" style="font-size:10.5px;color:var(--text-muted);">score, accuracy, deviation, overshoot, undershoot, smoothness, ttk, efficiency</span></label>
          <input type="text" class="input mono" id="sf-formula-input" value="${getActiveFormula(profile)}" style="font-size:12px;" />
          ${
            analysis.formulaError
              ? `<span class="text-red" style="font-size:11.5px;">Formula error: ${analysis.formulaError}</span>`
              : ''
          }
        </div>
      </div>
    </div>

    <div class="grid-main-side">
      <div class="card">
        <div class="card-header">
          <span class="card-title">Calibration Round Ledger (${profile.rounds.length})</span>
          <span style="font-size:12px;color:var(--text-muted);">Each round automatically shifts cm/360 across your range</span>
        </div>
        ${
          profile.rounds.length === 0
            ? `<div class="empty-chart"><div class="empty-chart-title">No rounds in this profile</div><div class="empty-chart-sub">Click "Play Next Round" above to launch your first test sensitivity.</div></div>`
            : `
          <div style="overflow-x:auto;max-height:320px;overflow-y:auto;">
            <table class="data-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Scenario</th>
                  <th>cm/360</th>
                  <th>${game.shortName} Sens</th>
                  <th>Score</th>
                  <th>Acc</th>
                  <th>Dev</th>
                  <th>Over / Under</th>
                  <th>Smooth</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                ${[...profile.rounds]
                  .reverse()
                  .map(
                    (r, idx) => `
                  <tr>
                    <td class="mono text-muted">${profile.rounds.length - idx}</td>
                    <td style="font-weight:600;">${r.scenarioName}</td>
                    <td class="mono text-cyan">${r.cm360}</td>
                    <td class="mono">${cm360ToGameSens(r.cm360, profile.gameId, profile.dpi)}</td>
                    <td class="mono">${r.score}</td>
                    <td class="mono">${r.accuracy}%</td>
                    <td class="mono">${r.pathDeviationDeg}°</td>
                    <td class="mono">${r.overshootPct}% / ${r.undershootPct}%</td>
                    <td class="mono text-green">${r.smoothnessPct}%</td>
                    <td><button class="btn btn-ghost btn-sm text-red" data-del-round="${r.id}" title="Remove outlier round">×</button></td>
                  </tr>
                `
                  )
                  .join('')}
              </tbody>
            </table>
          </div>
        `
        }
      </div>

      <div class="card stack-sm">
        <div class="card-header" style="margin-bottom:4px;">
          <span class="card-title">Scenario Breakdown</span>
          <span class="badge">${profile.scenarioIds.length} PLAYLIST</span>
        </div>
        ${
          analysis.scenarioBreakdown.length === 0
            ? `<p style="font-size:12.5px;color:var(--text-secondary);">Play calibration rounds to compare your optimal sensitivity per scenario.</p>`
            : analysis.scenarioBreakdown
                .map(
                  (sb) => `
              <div style="padding:10px 12px;background:var(--bg-obsidian);border:1px solid var(--border-subtle);border-radius:8px;">
                <div class="row-between">
                  <strong style="font-size:13px;">${sb.scenarioName}</strong>
                  <span class="badge mono">${sb.rounds} rds</span>
                </div>
                <div class="row-between" style="margin-top:6px;font-size:12px;color:var(--text-secondary);">
                  <span class="mono">Best: <strong class="text-green">${sb.bestCm360} cm</strong></span>
                  <span class="mono">Avg: ${sb.avgScore} · ${sb.avgAccuracy}%</span>
                </div>
              </div>
            `
                )
                .join('')
        }
      </div>
    </div>

    ${
      showNewProfileModal
        ? `
      <div class="modal-backdrop" id="sf-modal-backdrop">
        <div class="modal-card stack-md">
          <div class="row-between">
            <h2 style="font-size:17px;font-weight:700;">Create Sensitivity Finder Profile</h2>
            <button class="btn btn-ghost btn-sm" id="sf-modal-close">✕</button>
          </div>
          <div class="field">
            <label>Profile Name</label>
            <input type="text" class="input" id="new-prof-name" placeholder="e.g. CS2 Faceit Main" />
          </div>
          <div class="field">
            <label>Target FPS Game</label>
            <select class="select" id="new-prof-game">
              ${GAME_PRESETS.map((g) => `<option value="${g.id}">${g.name} (Rec: ${g.recommendedRangeCm[0]}–${g.recommendedRangeCm[1]} cm/360)</option>`).join('')}
            </select>
          </div>
          <div class="grid-3">
            <div class="field">
              <label>Mouse DPI</label>
              <input type="number" class="input mono" id="new-prof-dpi" value="${state.settings.dpi}" />
            </div>
            <div class="field">
              <label>Min cm/360</label>
              <input type="number" class="input mono" id="new-prof-min" value="24" />
            </div>
            <div class="field">
              <label>Max cm/360</label>
              <input type="number" class="input mono" id="new-prof-max" value="56" />
            </div>
          </div>
          <div class="row" style="justify-content:flex-end;">
            <button class="btn" id="sf-modal-cancel">Cancel</button>
            <button class="btn btn-primary" id="sf-modal-submit">Create Profile</button>
          </div>
        </div>
      </div>
    `
        : ''
    }
  `;

  container.querySelector('#sf-profile-select')?.addEventListener('change', (e) => {
    store.setActiveProfile((e.target as HTMLSelectElement).value);
  });

  container.querySelector('#sf-metric-select')?.addEventListener('change', (e) => {
    selectedMetric = (e.target as HTMLSelectElement).value as ChartMetricKey;
    renderSensFinderView(container, actions);
  });

  container.querySelector('#sf-play-next-btn')?.addEventListener('click', () => {
    actions.launchCalibrationRound(nextScenarioId, analysis.recommendedNextCm360, profile.id);
  });

  container.querySelector('#sf-apply-opt-btn')?.addEventListener('click', () => {
    store.updateSettings({
      cm360: analysis.optimalCm360,
      dpi: profile.dpi,
      activeGameId: profile.gameId,
    });
    actions.notify(`Applied optimal ${analysis.optimalCm360} cm/360 (${optGameSens} ${game.shortName}) to Trainer.`);
  });

  container.querySelector('#sf-open-conv-btn')?.addEventListener('click', () => {
    store.updateSettings({ cm360: analysis.optimalCm360, dpi: profile.dpi, activeGameId: profile.gameId });
    store.setTab('converter');
  });

  container.querySelector('#sf-min-cm')?.addEventListener('change', (e) => {
    const val = Math.max(8, Number((e.target as HTMLInputElement).value) || 20);
    store.updateProfile(profile.id, { minCm360: Math.min(val, profile.maxCm360 - 4) });
  });

  container.querySelector('#sf-max-cm')?.addEventListener('change', (e) => {
    const val = Math.max(14, Number((e.target as HTMLInputElement).value) || 55);
    store.updateProfile(profile.id, { maxCm360: Math.max(val, profile.minCm360 + 4) });
  });

  container.querySelector('#sf-dpi')?.addEventListener('change', (e) => {
    const val = Math.max(100, Number((e.target as HTMLInputElement).value) || 800);
    store.updateProfile(profile.id, { dpi: val });
  });

  container.querySelector('#sf-falloff')?.addEventListener('input', (e) => {
    const val = Number((e.target as HTMLInputElement).value);
    store.updateProfile(profile.id, { dataFalloff: val });
  });

  container.querySelector('#sf-formula-preset')?.addEventListener('change', (e) => {
    const preset = (e.target as HTMLSelectElement).value as FormulaPreset;
    if (preset === 'custom') {
      store.updateProfile(profile.id, { formulaPreset: 'custom' });
    } else {
      store.updateProfile(profile.id, {
        formulaPreset: preset,
        customFormula: FORMULA_PRESETS[preset].formula,
      });
    }
  });

  container.querySelector('#sf-formula-input')?.addEventListener('change', (e) => {
    store.updateProfile(profile.id, {
      formulaPreset: 'custom',
      customFormula: (e.target as HTMLInputElement).value,
    });
  });

  container.querySelectorAll<HTMLButtonElement>('[data-del-round]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (btn.dataset.delRound) store.deleteSensRound(profile.id, btn.dataset.delRound);
    });
  });

  // Modal listeners
  container.querySelector('#sf-new-profile-btn')?.addEventListener('click', () => {
    showNewProfileModal = true;
    renderSensFinderView(container, actions);
  });

  const closeModal = () => {
    showNewProfileModal = false;
    renderSensFinderView(container, actions);
  };
  container.querySelector('#sf-modal-close')?.addEventListener('click', closeModal);
  container.querySelector('#sf-modal-cancel')?.addEventListener('click', closeModal);

  container.querySelector('#new-prof-game')?.addEventListener('change', (e) => {
    const g = getGameById((e.target as HTMLSelectElement).value);
    const minEl = container.querySelector<HTMLInputElement>('#new-prof-min');
    const maxEl = container.querySelector<HTMLInputElement>('#new-prof-max');
    if (minEl) minEl.value = String(g.recommendedRangeCm[0]);
    if (maxEl) maxEl.value = String(g.recommendedRangeCm[1]);
  });

  container.querySelector('#sf-modal-submit')?.addEventListener('click', () => {
    const name = (container.querySelector<HTMLInputElement>('#new-prof-name')?.value || '').trim();
    const gameId = container.querySelector<HTMLSelectElement>('#new-prof-game')?.value || 'valorant';
    const dpi = Number(container.querySelector<HTMLInputElement>('#new-prof-dpi')?.value) || 800;
    const minCm = Number(container.querySelector<HTMLInputElement>('#new-prof-min')?.value) || 24;
    const maxCm = Number(container.querySelector<HTMLInputElement>('#new-prof-max')?.value) || 56;
    store.createProfile(name, gameId, dpi, minCm, maxCm);
    showNewProfileModal = false;
    actions.notify(`Created Sensitivity Finder profile for ${getGameById(gameId).name}.`);
  });
}
