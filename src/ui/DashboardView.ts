import { store } from '../state/store';
import { analyzeSensFinderProfile } from '../algorithms/SensFinder';
import { cm360ToGameSens, getGameById } from '../data/games';
import { DAILY_ROUTINES } from '../data/scenarios';
import { renderImprovementChart } from './charts';

export function renderDashboardView(
  container: HTMLElement,
  actions: {
    launchScenario: (scenarioId: string, overrideCm360?: number, profileId?: string) => void;
    openRunInReplay: (runId: string) => void;
  }
): void {
  const state = store.getState();
  const profile = store.getActiveProfile();
  const game = getGameById(profile.gameId);
  const analysis = analyzeSensFinderProfile(profile);
  const gameSens = cm360ToGameSens(analysis.optimalCm360, profile.gameId, profile.dpi);
  const smartPick = store.getSmartPlayRecommendation();

  const recentRuns = state.runs.slice(0, 6);
  const avgAcc =
    recentRuns.length > 0
      ? (recentRuns.reduce((s, r) => s + r.accuracy, 0) / recentRuns.length).toFixed(1)
      : '—';
  const avgDev =
    recentRuns.length > 0
      ? (recentRuns.reduce((s, r) => s + r.pathDeviationDeg, 0) / recentRuns.length).toFixed(2)
      : '—';
  const avgSmooth =
    recentRuns.length > 0
      ? (recentRuns.reduce((s, r) => s + r.smoothnessPct, 0) / recentRuns.length).toFixed(1)
      : '—';

  const playMins = Math.max(1, Math.round(state.totalPlaySec / 60));

  container.innerHTML = `
    <div class="page-header">
      <div>
        <h1 class="page-title">Command Center</h1>
        <p class="page-subtitle">Adaptive sensitivity calibration, mechanical telemetry, and precision training.</p>
      </div>
      <div class="row">
        ${
          state.hasDemoData
            ? `<button class="btn btn-sm" id="dash-clear-demo" title="Remove pre-loaded sample runs and start clean">Clear Demo Data</button>`
            : ''
        }
        <button class="btn btn-cyan" id="dash-start-sf">Run Calibration Round (${analysis.recommendedNextCm360} cm)</button>
        <button class="btn btn-primary" id="dash-smart-play">Smart Play: ${smartPick.scenario.name}</button>
      </div>
    </div>

    <div class="grid-4" style="margin-bottom: 16px;">
      <div class="kpi-card">
        <span class="kpi-label">Optimal Sensitivity (${game.shortName})</span>
        <span class="kpi-value text-orange">${gameSens} <span style="font-size:13px;color:var(--text-secondary)">@ ${profile.dpi} DPI</span></span>
        <span class="kpi-sub mono">${analysis.optimalCm360} cm/360° · ${analysis.confidencePct}% confidence</span>
      </div>
      <div class="kpi-card">
        <span class="kpi-label">Recent Accuracy &amp; Deviation</span>
        <span class="kpi-value text-cyan">${avgAcc}${avgAcc !== '—' ? '%' : ''}</span>
        <span class="kpi-sub mono">Avg Path Deviation: ${avgDev}${avgDev !== '—' ? '°' : ''}</span>
      </div>
      <div class="kpi-card">
        <span class="kpi-label">Tracking Smoothness</span>
        <span class="kpi-value text-green">${avgSmooth}${avgSmooth !== '—' ? '%' : ''}</span>
        <span class="kpi-sub">${state.runs.length} recorded telemetry runs</span>
      </div>
      <div class="kpi-card">
        <span class="kpi-label">Training Streak</span>
        <span class="kpi-value">${state.dailyStreak} <span style="font-size:14px;color:var(--text-secondary)">days</span></span>
        <span class="kpi-sub mono">${playMins} min active arena time</span>
      </div>
    </div>

    <div class="grid-main-side" style="margin-bottom: 16px;">
      <div class="card">
        <div class="card-header">
          <span class="card-title">Overall Improvement Telemetry</span>
          <div class="row" style="font-size:11.5px;">
            <span class="mono text-orange">■ Accuracy</span>
            <span class="mono text-cyan">■ Smoothness</span>
            <span class="mono text-green">--- Path Efficiency</span>
          </div>
        </div>
        ${renderImprovementChart(state.runs)}
      </div>

      <div class="card stack-md">
        <div class="card-header" style="margin-bottom:0;">
          <span class="card-title">Smart Play Recommendation</span>
          <span class="badge badge-orange">ADAPTIVE</span>
        </div>
        <div>
          <div style="font-size:17px;font-weight:700;margin-bottom:4px;">${smartPick.scenario.name}</div>
          <p style="font-size:12.5px;color:var(--text-secondary);line-height:1.5;">${smartPick.reason}</p>
        </div>
        <div class="row">
          <span class="badge">${smartPick.scenario.category.toUpperCase()}</span>
          <span class="badge">${smartPick.scenario.difficulty}</span>
          <span class="badge mono">${smartPick.scenario.durationSec}s</span>
        </div>
        <div class="row" style="margin-top:auto;">
          <button class="btn btn-primary" id="dash-smart-launch" style="flex:1;">Launch Smart Play</button>
          <button class="btn" id="dash-open-trainer">Browse All</button>
        </div>
      </div>
    </div>

    <div class="grid-main-side">
      <div class="card">
        <div class="card-header">
          <span class="card-title">Recent Runs &amp; Replays</span>
          <button class="btn btn-ghost btn-sm" id="dash-open-analysis">View Full Analysis →</button>
        </div>
        ${
          recentRuns.length === 0
            ? `<div class="empty-chart"><div class="empty-chart-title">No runs recorded yet</div><div class="empty-chart-sub">Launch a scenario to capture full 3D mouse telemetry and replays.</div></div>`
            : `
          <div style="overflow-x:auto;">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Scenario</th>
                  <th>Score</th>
                  <th>Acc</th>
                  <th>Dev</th>
                  <th>Over / Under</th>
                  <th>cm/360</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                ${recentRuns
                  .map(
                    (r) => `
                  <tr>
                    <td>
                      <div style="font-weight:600;">${r.scenarioName}</div>
                      <div style="font-size:11px;color:var(--text-muted);">${r.category.toUpperCase()}</div>
                    </td>
                    <td class="mono" style="font-weight:700;">${r.score}</td>
                    <td class="mono text-cyan">${r.accuracy}%</td>
                    <td class="mono">${r.pathDeviationDeg}°</td>
                    <td class="mono"><span class="text-amber">${r.overshootPct}%</span> / <span class="text-cyan">${r.undershootPct}%</span></td>
                    <td class="mono">${r.cm360}</td>
                    <td style="text-align:right;">
                      <button class="btn btn-sm" data-replay-id="${r.id}">Replay</button>
                    </td>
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
          <span class="card-title">Daily Routines</span>
          <span class="badge badge-cyan">4 PROTOCOLS</span>
        </div>
        ${DAILY_ROUTINES.map(
          (rt) => `
          <div style="padding:10px 12px;background:var(--bg-obsidian);border:1px solid var(--border-subtle);border-radius:8px;display:flex;align-items:center;justify-content:space-between;gap:10px;">
            <div>
              <div style="font-weight:700;font-size:13.5px;">${rt.name}</div>
              <div style="font-size:11.5px;color:var(--text-secondary);">${rt.subtitle} · ${rt.estimatedMin} min</div>
            </div>
            <button class="btn btn-sm btn-primary" data-routine-first="${rt.steps[0].scenarioId}">Start</button>
          </div>
        `
        ).join('')}
      </div>
    </div>
  `;

  container.querySelector('#dash-clear-demo')?.addEventListener('click', () => {
    store.clearDemoData();
  });

  container.querySelector('#dash-start-sf')?.addEventListener('click', () => {
    const nextScenarioId =
      profile.scenarioIds[profile.rounds.length % Math.max(1, profile.scenarioIds.length)] || 'boxed-microflicks';
    actions.launchScenario(nextScenarioId, analysis.recommendedNextCm360, profile.id);
  });

  const launchSmart = () => actions.launchScenario(smartPick.scenario.id);
  container.querySelector('#dash-smart-play')?.addEventListener('click', launchSmart);
  container.querySelector('#dash-smart-launch')?.addEventListener('click', launchSmart);
  container.querySelector('#dash-open-trainer')?.addEventListener('click', () => store.setTab('trainer'));
  container.querySelector('#dash-open-analysis')?.addEventListener('click', () => store.setTab('analysis'));

  container.querySelectorAll<HTMLButtonElement>('[data-replay-id]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (btn.dataset.replayId) actions.openRunInReplay(btn.dataset.replayId);
    });
  });

  container.querySelectorAll<HTMLButtonElement>('[data-routine-first]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (btn.dataset.routineFirst) actions.launchScenario(btn.dataset.routineFirst);
    });
  });
}
