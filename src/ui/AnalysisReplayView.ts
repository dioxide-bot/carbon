import { store } from '../state/store';
import { ArenaEngine } from '../engine/ArenaEngine';
import { ReplayFrame, ReplayMarker, RunTelemetry } from '../types';
import { renderDiagnosticRadar } from './charts';

let selectedRunId: string | null = null;
let replaySpeed = 1;
let showOptimalOverlay = true;
let showTrailOverlay = true;

const PLAYBACK_SPEEDS = [0.1, 0.25, 0.5, 1, 2] as const;

export function setSelectedReplayRunId(runId: string): void {
  selectedRunId = runId;
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatTime(sec: number): string {
  const safe = Math.max(0, sec);
  const mins = Math.floor(safe / 60);
  const rem = safe - mins * 60;
  if (mins > 0) {
    return `${mins}:${rem.toFixed(2).padStart(5, '0')}`;
  }
  return `${safe.toFixed(2)}s`;
}

function formatTimestamp(ts: number): string {
  try {
    const d = new Date(ts);
    return d.toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

function getRunDuration(run: RunTelemetry): number {
  if (run.frames.length === 0) return 0;
  return Math.max(0, run.frames[run.frames.length - 1].t);
}

function findFrameAtTime(frames: ReplayFrame[], t: number): ReplayFrame | null {
  if (frames.length === 0) return null;
  let lo = 0;
  let hi = frames.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (frames[mid].t <= t) lo = mid;
    else hi = mid - 1;
  }
  return frames[lo];
}

interface CoachingInsight {
  tone: 'warn' | 'info' | 'good';
  title: string;
  body: string;
}

function buildCoachingInsights(run: RunTelemetry): CoachingInsight[] {
  const insights: CoachingInsight[] = [];

  // Overshoot vs Undershoot sensitivity diagnosis
  if (run.overshootPct >= 18 || (run.overshootPct > run.undershootPct + 6 && run.overshootPct >= 12)) {
    const suggestedCm = (run.cm360 + 3).toFixed(1);
    insights.push({
      tone: 'warn',
      title: `Overshoot Detected (${run.overshootPct}% of flicks)`,
      body: `Crosshair momentum frequently carries past target center at ${run.cm360} cm/360°. Consider raising cm/360° toward ~${suggestedCm} cm (slower sens) or drilling micro-flick stopping power to tighten deceleration.`,
    });
  } else if (run.undershootPct >= 18 || (run.undershootPct > run.overshootPct + 6 && run.undershootPct >= 12)) {
    const suggestedCm = Math.max(12, run.cm360 - 3).toFixed(1);
    insights.push({
      tone: 'warn',
      title: `Undershoot Tendency (${run.undershootPct}% of flicks)`,
      body: `Initial ballistic flicks are stalling short before a secondary micro-adjustment. Try lowering cm/360° toward ~${suggestedCm} cm (faster sens) or committing deeper on the primary arm sweep.`,
    });
  } else {
    insights.push({
      tone: 'good',
      title: `Balanced Stopping Control (${run.overshootPct}% over / ${run.undershootPct}% under)`,
      body: `Your flick stopping accuracy at ${run.cm360} cm/360° is well-centered with minimal terminal correction bias.`,
    });
  }

  // Smoothness diagnosis
  if (run.smoothnessPct < 80) {
    insights.push({
      tone: 'warn',
      title: `Low Tracking Smoothness (${run.smoothnessPct}%)`,
      body: `Elevated angular jerk indicates micro-jitter or grip tension during continuous motion. Run Smoothness Sphere or Strafe Microtrack in the Tracking Lab with a relaxed wrist.`,
    });
  } else if (run.smoothnessPct >= 90) {
    insights.push({
      tone: 'good',
      title: `High Stability & Smoothness (${run.smoothnessPct}%)`,
      body: `Clean velocity profile with minimal micro-jitter — ideal foundation for pushing faster target-switching tempo.`,
    });
  }

  // Path deviation diagnosis
  if (run.pathDeviationDeg > 1.3) {
    insights.push({
      tone: 'warn',
      title: `Curved Flick Pathing (${run.pathDeviationDeg}° avg deviation)`,
      body: `Transitions are arcing off the shortest vector between targets. Enable Static Path Check (Static Reality Check) in the 3D Trainer to visually lock onto straight-line flick trajectories.`,
    });
  } else if (run.efficiencyPct < 82) {
    insights.push({
      tone: 'info',
      title: `Path Efficiency Opportunity (${run.efficiencyPct}%)`,
      body: `Actual mouse travel exceeded ideal inter-target distance. Use 0.25x replay speed with Optimal Aim Path enabled to inspect wasted travel arcs.`,
    });
  }

  // Accuracy / click-confirmation diagnosis
  if (run.accuracy < 75) {
    insights.push({
      tone: 'info',
      title: `Shot Confirmation Discipline (${run.accuracy}% acc)`,
      body: `Jump to the red Miss markers on the timeline above to check whether shots fired before the crosshair settled inside the hitbox.`,
    });
  } else if (insights.length < 3) {
    insights.push({
      tone: 'info',
      title: `Tempo & Acquisition (${run.avgTtkMs} ms TTK · ${run.reactionMs} ms reaction)`,
      body: `Averaging ${run.kpm} KPM at ${run.avgSpeedDegPerSec}°/s mouse velocity. Scrub to amber/orange timeline markers at 0.25x speed to shave milliseconds off your slowest transitions.`,
    });
  }

  return insights.slice(0, 4);
}

function countMarkersByType(markers: ReplayMarker[]): Record<ReplayMarker['type'], number> {
  const counts: Record<ReplayMarker['type'], number> = {
    kill: 0,
    overshoot: 0,
    undershoot: 0,
    miss: 0,
    deviation: 0,
  };
  for (const m of markers) {
    counts[m.type]++;
  }
  return counts;
}

export function mountAnalysisReplayView(
  container: HTMLElement,
  actions: {
    launchScenario: (scenarioId: string) => void;
    notify: (msg: string) => void;
  }
): () => void {
  let engine: ArenaEngine | null = null;
  let unmounted = false;
  let isPlaying = false;
  let currentTime = 0;
  let activeCleanupFns: Array<() => void> = [];

  const cleanupActiveHandlers = () => {
    for (const fn of activeCleanupFns) {
      fn();
    }
    activeCleanupFns = [];
  };

  const destroyEngine = () => {
    if (engine) {
      engine.destroy();
      engine = null;
    }
  };

  const render = () => {
    cleanupActiveHandlers();
    destroyEngine();

    const state = store.getState();
    const runs = state.runs;

    if (runs.length === 0) {
      selectedRunId = null;
      container.innerHTML = `
        <div class="page-header">
          <div>
            <h1 class="page-title">Analysis &amp; 3D Replay Space</h1>
            <p class="page-subtitle">Frame-by-frame 3D replay scrubber, path deviation diagnostics, and mistake timeline.</p>
          </div>
        </div>

        <div class="card">
          <div class="empty-chart" style="padding: 56px 24px;">
            <div class="empty-chart-title" style="font-size: 16px;">No Recorded Runs Available</div>
            <div class="empty-chart-sub" style="max-width: 440px; margin: 6px auto 18px;">
              All replay telemetry runs have been cleared. Complete a scenario in the 3D Trainer or Sensitivity Finder to unlock interactive 3D playback, mistake markers, and diagnostic breakdowns.
            </div>
            <div class="row" style="justify-content: center;">
              <button class="btn btn-primary" id="replay-empty-launch">Launch Boxed Microflicks</button>
              <button class="btn" id="replay-empty-trainer">Open Scenario Library</button>
            </div>
          </div>
        </div>
      `;

      container.querySelector('#replay-empty-launch')?.addEventListener('click', () => {
        actions.launchScenario('boxed-microflicks');
      });
      container.querySelector('#replay-empty-trainer')?.addEventListener('click', () => {
        store.setTab('trainer');
      });
      return;
    }

    const selectedRun = runs.find((r) => r.id === selectedRunId) || runs[0];
    selectedRunId = selectedRun.id;
    const duration = getRunDuration(selectedRun);
    const hasFrames = selectedRun.frames.length > 0 && duration > 0;
    const markerCounts = countMarkersByType(selectedRun.markers);
    const insights = buildCoachingInsights(selectedRun);
    isPlaying = false;
    currentTime = 0;

    container.innerHTML = `
      <div class="page-header">
        <div>
          <h1 class="page-title">Analysis &amp; 3D Replay Space</h1>
          <p class="page-subtitle">
            Inspecting <strong style="color:var(--text-primary);">${escapeHtml(selectedRun.scenarioName)}</strong>
            · ${selectedRun.cm360} cm/360° @ ${selectedRun.dpi} DPI
            · ${selectedRun.frames.length} captured frames
          </p>
        </div>
        <div class="row">
          <button class="btn btn-primary" id="replay-launch-scenario-top">Replay Scenario in Trainer</button>
        </div>
      </div>

      <div class="grid-side-main">
        <!-- Left Sidebar: Recorded Runs Master List -->
        <aside class="card stack-sm" style="align-self:start;">
          <div class="card-header" style="margin-bottom:4px;">
            <span class="card-title">Recorded Runs</span>
            <span class="badge mono">${runs.length}</span>
          </div>

          <div class="stack-sm" style="max-height: 760px; overflow-y: auto; padding-right: 2px;">
            ${runs
              .map((run) => {
                const isSelected = run.id === selectedRun.id;
                const borderColor = isSelected ? 'var(--accent-cyan)' : 'var(--border-subtle)';
                const bgColor = isSelected ? 'var(--accent-cyan-dim)' : 'var(--bg-obsidian)';
                return `
                  <div
                    class="replay-run-item"
                    data-run-select="${escapeHtml(run.id)}"
                    role="button"
                    tabindex="0"
                    style="
                      padding: 10px 12px;
                      border-radius: var(--radius-sm);
                      border: 1px solid ${borderColor};
                      background: ${bgColor};
                      cursor: pointer;
                      transition: border-color 0.14s, background 0.14s;
                      display: flex;
                      flex-direction: column;
                      gap: 6px;
                    "
                  >
                    <div class="row-between" style="flex-wrap: nowrap; gap: 6px;">
                      <div style="min-width: 0;">
                        <div style="font-weight: 700; font-size: 13px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">
                          ${escapeHtml(run.scenarioName)}
                        </div>
                        <div style="font-size: 11px; color: var(--text-muted);">
                          ${run.category.toUpperCase()} · ${formatTimestamp(run.timestamp)}
                        </div>
                      </div>
                      <button
                        class="btn btn-ghost btn-sm"
                        data-run-delete="${escapeHtml(run.id)}"
                        title="Delete run"
                        aria-label="Delete run ${escapeHtml(run.scenarioName)}"
                        style="padding: 3px 7px; color: var(--text-muted); flex-shrink: 0;"
                      >✕</button>
                    </div>

                    <div class="row-between" style="font-size: 11.5px;">
                      <div class="row" style="gap: 6px;">
                        <span class="mono" style="font-weight: 700; color: var(--text-primary);">${run.score}</span>
                        <span class="mono text-cyan">${run.accuracy}%</span>
                        <span class="mono text-muted">${run.cm360}cm</span>
                      </div>
                      ${run.isDemo ? `<span class="badge badge-amber" style="font-size: 10px; padding: 1px 5px;">DEMO</span>` : ''}
                    </div>
                  </div>
                `;
              })
              .join('')}
          </div>
        </aside>

        <!-- Right Main Column: 3D Replay Viewport, Controls, Timeline, Telemetry & Diagnostics -->
        <section class="stack-md" style="min-width: 0;">
          <!-- 1. Live 3D Replay Viewport -->
          <div class="card stack-sm" style="padding: 14px;">
            <div class="arena-shell" id="replay-arena-shell">
              <canvas class="arena-canvas" id="replay-arena-canvas"></canvas>

              <div class="arena-hud-top">
                <div class="hud-pill">
                  <span class="badge badge-cyan" style="padding: 1px 6px;">3D REPLAY</span>
                  <span style="color: var(--text-primary); font-weight: 700;">${escapeHtml(selectedRun.scenarioName)}</span>
                  ${selectedRun.isDemo ? `<span class="badge badge-amber" style="padding: 1px 5px;">DEMO</span>` : ''}
                </div>
                <div class="hud-pill">
                  <span>DEV <strong class="text-orange" id="replay-hud-dev">0.00°</strong></span>
                  <span>VEL <strong class="text-cyan" id="replay-hud-speed">0.0°/s</strong></span>
                  <span id="replay-hud-event" class="text-muted">PAUSED</span>
                </div>
              </div>

              ${
                !hasFrames
                  ? `
                <div class="arena-overlay">
                  <h3>No Frame Telemetry Captured</h3>
                  <p>This run only contains aggregate metrics without 3D replay frames.</p>
                </div>
              `
                  : ''
              }
            </div>

            <!-- 2. Replay Playback Controls -->
            <div class="row-between" style="padding-top: 4px; gap: 10px;">
              <div class="row" style="gap: 8px;">
                <button class="btn btn-primary btn-sm" id="replay-play-btn" ${!hasFrames ? 'disabled' : ''}>▶ Play</button>
                <button class="btn btn-sm" id="replay-restart-btn" title="Jump to start" ${!hasFrames ? 'disabled' : ''}>↺</button>
                <span class="mono" id="replay-time-readout" style="font-size: 12.5px; color: var(--text-primary); min-width: 112px;">
                  ${formatTime(0)} / ${formatTime(duration)}
                </span>
              </div>

              <div class="row" style="gap: 6px;">
                <span style="font-size: 11px; color: var(--text-muted); text-transform: uppercase; letter-spacing: 0.05em;">Speed</span>
                <div class="chip-bar" style="gap: 4px;">
                  ${PLAYBACK_SPEEDS.map(
                    (spd) => `
                    <button
                      class="chip ${replaySpeed === spd ? 'active' : ''}"
                      data-replay-speed="${spd}"
                      style="padding: 3px 8px; font-size: 11.5px;"
                    >${spd}x</button>
                  `
                  ).join('')}
                </div>
              </div>

              <div class="row" style="gap: 6px;">
                <button
                  class="btn btn-sm ${showOptimalOverlay ? 'btn-cyan' : ''}"
                  id="replay-toggle-optimal"
                  title="Toggle green dashed ideal shortest-path aim vector"
                >Optimal Path</button>
                <button
                  class="btn btn-sm ${showTrailOverlay ? 'btn-cyan' : ''}"
                  id="replay-toggle-trail"
                  title="Toggle cyan actual crosshair movement trail"
                >Mouse Trail</button>
              </div>
            </div>

            <!-- 3. Interactive Mistake Timeline Scrubber -->
            <div class="timeline-box">
              <div class="row-between" style="font-size: 11.5px;">
                <span class="card-title" style="font-size: 11.5px;">Mistake &amp; Event Timeline</span>
                <span class="mono text-secondary" id="replay-marker-info" style="font-size: 11.5px; color: var(--text-secondary);">
                  Click track to scrub or click any marker to jump
                </span>
              </div>

              <div class="timeline-track" id="replay-timeline-track" role="slider" aria-label="Replay timeline scrubber" aria-valuemin="0" aria-valuemax="${duration.toFixed(2)}" aria-valuenow="0">
                <div class="timeline-progress" id="replay-timeline-progress" style="width: 0%;"></div>
                ${
                  duration > 0
                    ? selectedRun.markers
                        .map((m, idx) => {
                          const pct = Math.max(0.4, Math.min(99.6, (m.t / duration) * 100));
                          const title = `${m.label}${m.value ? ` (${m.value})` : ''} @ ${formatTime(m.t)}`;
                          return `<div
                            class="timeline-marker marker-${m.type}"
                            data-marker-idx="${idx}"
                            style="left: ${pct.toFixed(2)}%;"
                            title="${escapeHtml(title)}"
                          ></div>`;
                        })
                        .join('')
                    : ''
                }
                <div class="timeline-playhead" id="replay-timeline-playhead" style="left: 0%;"></div>
              </div>

              <div class="row-between" style="font-size: 11.5px; color: var(--text-secondary);">
                <div class="row" style="gap: 12px;">
                  <span class="row" style="gap: 5px;">
                    <span class="marker-kill" style="width: 9px; height: 9px; border-radius: 2px; display: inline-block;"></span>
                    Kill <span class="mono text-muted">(${markerCounts.kill})</span>
                  </span>
                  <span class="row" style="gap: 5px;">
                    <span class="marker-overshoot" style="width: 9px; height: 9px; border-radius: 2px; display: inline-block;"></span>
                    Overshoot <span class="mono text-muted">(${markerCounts.overshoot})</span>
                  </span>
                  <span class="row" style="gap: 5px;">
                    <span class="marker-undershoot" style="width: 9px; height: 9px; border-radius: 2px; display: inline-block;"></span>
                    Undershoot <span class="mono text-muted">(${markerCounts.undershoot})</span>
                  </span>
                  <span class="row" style="gap: 5px;">
                    <span class="marker-miss" style="width: 9px; height: 9px; border-radius: 2px; display: inline-block;"></span>
                    Miss <span class="mono text-muted">(${markerCounts.miss})</span>
                  </span>
                  <span class="row" style="gap: 5px;">
                    <span class="marker-deviation" style="width: 9px; height: 9px; border-radius: 2px; display: inline-block;"></span>
                    Deviation <span class="mono text-muted">(${markerCounts.deviation})</span>
                  </span>
                </div>
                <span class="mono text-muted">${selectedRun.markers.length} events</span>
              </div>
            </div>
          </div>

          <!-- 4. Full Telemetry KPI Grid -->
          <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(168px, 1fr)); gap: 12px;">
            <div class="kpi-card">
              <span class="kpi-label">Score</span>
              <span class="kpi-value text-orange">${selectedRun.score}</span>
              <span class="kpi-sub">${selectedRun.category.toUpperCase()} benchmark</span>
            </div>
            <div class="kpi-card">
              <span class="kpi-label">Accuracy</span>
              <span class="kpi-value text-cyan">${selectedRun.accuracy}%</span>
              <span class="kpi-sub mono">${selectedRun.hits} / ${selectedRun.shots} shots</span>
            </div>
            <div class="kpi-card">
              <span class="kpi-label">Kills &amp; KPM</span>
              <span class="kpi-value text-green">${selectedRun.kills}</span>
              <span class="kpi-sub mono">${selectedRun.kpm} KPM</span>
            </div>
            <div class="kpi-card">
              <span class="kpi-label">Avg TTK &amp; Reaction</span>
              <span class="kpi-value">${selectedRun.avgTtkMs}<span style="font-size:13px;color:var(--text-secondary)">ms</span></span>
              <span class="kpi-sub mono">Reaction: ${selectedRun.reactionMs} ms</span>
            </div>
            <div class="kpi-card">
              <span class="kpi-label">Path Deviation</span>
              <span class="kpi-value ${selectedRun.pathDeviationDeg > 1.3 ? 'text-amber' : 'text-green'}">${selectedRun.pathDeviationDeg}°</span>
              <span class="kpi-sub">Ideal vector drift</span>
            </div>
            <div class="kpi-card">
              <span class="kpi-label">Overshoot / Undershoot</span>
              <span class="kpi-value" style="font-size: 20px;">
                <span class="text-amber">${selectedRun.overshootPct}%</span>
                <span style="color: var(--text-muted);">/</span>
                <span class="text-cyan">${selectedRun.undershootPct}%</span>
              </span>
              <span class="kpi-sub">Flick stopping bias</span>
            </div>
            <div class="kpi-card">
              <span class="kpi-label">Aiming Smoothness</span>
              <span class="kpi-value ${selectedRun.smoothnessPct < 80 ? 'text-amber' : 'text-green'}">${selectedRun.smoothnessPct}%</span>
              <span class="kpi-sub">Jerk-normalized stability</span>
            </div>
            <div class="kpi-card">
              <span class="kpi-label">Mouse Speed</span>
              <span class="kpi-value">${selectedRun.avgSpeedDegPerSec}<span style="font-size:13px;color:var(--text-secondary)">°/s</span></span>
              <span class="kpi-sub">Mean angular velocity</span>
            </div>
            <div class="kpi-card">
              <span class="kpi-label">Efficiency</span>
              <span class="kpi-value text-cyan">${selectedRun.efficiencyPct}%</span>
              <span class="kpi-sub">Ideal vs actual travel</span>
            </div>
            <div class="kpi-card">
              <span class="kpi-label">Tested cm/360</span>
              <span class="kpi-value">${selectedRun.cm360}<span style="font-size:13px;color:var(--text-secondary)">cm</span></span>
              <span class="kpi-sub mono">@ ${selectedRun.dpi} DPI</span>
            </div>
          </div>

          <!-- 5. Diagnostic Breakdown Card -->
          <div class="card">
            <div class="card-header">
              <div>
                <span class="card-title">Diagnostic Breakdown &amp; Coaching Insights</span>
              </div>
              <button class="btn btn-primary btn-sm" id="replay-launch-scenario-btn">Replay Scenario in Trainer</button>
            </div>

            <div class="grid-side-main" style="align-items: center;">
              <div class="stack-sm" style="align-items: center;">
                ${renderDiagnosticRadar(selectedRun)}
                <div class="row" style="justify-content: center; gap: 8px; font-size: 11px; color: var(--text-muted);">
                  <span class="badge">ACC ${selectedRun.accuracy}%</span>
                  <span class="badge">SMOOTH ${selectedRun.smoothnessPct}%</span>
                  <span class="badge">EFF ${selectedRun.efficiencyPct}%</span>
                </div>
              </div>

              <div class="stack-sm">
                ${insights
                  .map((ins) => {
                    const noticeClass =
                      ins.tone === 'warn'
                        ? 'notice notice-warn'
                        : ins.tone === 'info'
                          ? 'notice notice-info'
                          : 'notice';
                    const titleColor =
                      ins.tone === 'warn'
                        ? 'var(--accent-amber)'
                        : ins.tone === 'info'
                          ? 'var(--accent-cyan)'
                          : 'var(--accent-green)';
                    return `
                      <div class="${noticeClass}" style="flex-direction: column; gap: 3px;">
                        <div style="font-weight: 700; font-size: 12.5px; color: ${titleColor};">
                          ${escapeHtml(ins.title)}
                        </div>
                        <div style="color: var(--text-secondary); line-height: 1.45;">
                          ${escapeHtml(ins.body)}
                        </div>
                      </div>
                    `;
                  })
                  .join('')}
              </div>
            </div>
          </div>
        </section>
      </div>
    `;

    // DOM refs for fast 60fps replay tick updates
    const canvas = container.querySelector<HTMLCanvasElement>('#replay-arena-canvas');
    const playBtn = container.querySelector<HTMLButtonElement>('#replay-play-btn');
    const restartBtn = container.querySelector<HTMLButtonElement>('#replay-restart-btn');
    const timeReadout = container.querySelector<HTMLElement>('#replay-time-readout');
    const progressEl = container.querySelector<HTMLElement>('#replay-timeline-progress');
    const playheadEl = container.querySelector<HTMLElement>('#replay-timeline-playhead');
    const trackEl = container.querySelector<HTMLElement>('#replay-timeline-track');
    const markerInfoEl = container.querySelector<HTMLElement>('#replay-marker-info');
    const hudDevEl = container.querySelector<HTMLElement>('#replay-hud-dev');
    const hudSpeedEl = container.querySelector<HTMLElement>('#replay-hud-speed');
    const hudEventEl = container.querySelector<HTMLElement>('#replay-hud-event');

    const syncTimelineUi = (t: number, playing: boolean) => {
      currentTime = t;
      isPlaying = playing;
      const pct = duration > 0 ? Math.max(0, Math.min(100, (t / duration) * 100)) : 0;

      if (progressEl) progressEl.style.width = `${pct.toFixed(2)}%`;
      if (playheadEl) playheadEl.style.left = `${pct.toFixed(2)}%`;
      if (trackEl) trackEl.setAttribute('aria-valuenow', t.toFixed(2));
      if (timeReadout) timeReadout.textContent = `${formatTime(t)} / ${formatTime(duration)}`;
      if (playBtn) playBtn.textContent = playing ? '⏸ Pause' : '▶ Play';

      const frame = findFrameAtTime(selectedRun.frames, t);
      if (frame) {
        if (hudDevEl) hudDevEl.textContent = `${frame.deviationDeg.toFixed(2)}°`;
        if (hudSpeedEl) hudSpeedEl.textContent = `${frame.speedDegPerSec.toFixed(1)}°/s`;
        if (hudEventEl) {
          if (frame.kill) {
            hudEventEl.textContent = 'KILL';
            hudEventEl.className = 'text-green';
          } else if (frame.hit) {
            hudEventEl.textContent = 'HIT';
            hudEventEl.className = 'text-cyan';
          } else if (frame.shooting) {
            hudEventEl.textContent = 'MISS';
            hudEventEl.className = 'text-red';
          } else {
            hudEventEl.textContent = playing ? `${replaySpeed}x PLAY` : 'PAUSED';
            hudEventEl.className = playing ? 'text-orange' : 'text-muted';
          }
        }
      }
    };

    // Instantiate ArenaEngine for 3D Replay Viewport
    if (canvas) {
      engine = new ArenaEngine(canvas, state.settings, {
        onReplayTick: (t, playing) => {
          syncTimelineUi(t, playing);
        },
      });
      engine.setReplaySpeed(replaySpeed);
      engine.setReplayOverlays(showOptimalOverlay, showTrailOverlay);
      engine.loadReplay(selectedRun);
      requestAnimationFrame(() => {
        if (!unmounted) engine?.resize();
      });

      canvas.addEventListener('click', () => {
        if (!hasFrames || !engine) return;
        engine.setReplayPlaying(!isPlaying);
      });
    }

    // Play / Pause & Restart controls
    playBtn?.addEventListener('click', () => {
      if (!hasFrames || !engine) return;
      engine.setReplayPlaying(!isPlaying);
    });

    restartBtn?.addEventListener('click', () => {
      if (!hasFrames || !engine) return;
      engine.setReplayTime(0);
      if (markerInfoEl) markerInfoEl.textContent = 'Jumped to start (0.00s)';
    });

    // Speed selector buttons
    container.querySelectorAll<HTMLButtonElement>('[data-replay-speed]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextSpeed = Number(btn.dataset.replaySpeed);
        if (!Number.isFinite(nextSpeed) || nextSpeed <= 0) return;
        replaySpeed = nextSpeed;
        engine?.setReplaySpeed(replaySpeed);
        container.querySelectorAll<HTMLButtonElement>('[data-replay-speed]').forEach((el) => {
          el.classList.toggle('active', Number(el.dataset.replaySpeed) === replaySpeed);
        });
        syncTimelineUi(currentTime, isPlaying);
      });
    });

    // Overlay toggles
    const optimalBtn = container.querySelector<HTMLButtonElement>('#replay-toggle-optimal');
    const trailBtn = container.querySelector<HTMLButtonElement>('#replay-toggle-trail');

    optimalBtn?.addEventListener('click', () => {
      showOptimalOverlay = !showOptimalOverlay;
      optimalBtn.classList.toggle('btn-cyan', showOptimalOverlay);
      engine?.setReplayOverlays(showOptimalOverlay, showTrailOverlay);
    });

    trailBtn?.addEventListener('click', () => {
      showTrailOverlay = !showTrailOverlay;
      trailBtn.classList.toggle('btn-cyan', showTrailOverlay);
      engine?.setReplayOverlays(showOptimalOverlay, showTrailOverlay);
    });

    // Timeline scrubbing (click + drag)
    if (trackEl && hasFrames) {
      let dragging = false;

      const scrubToClientX = (clientX: number) => {
        if (!engine || duration <= 0) return;
        const rect = trackEl.getBoundingClientRect();
        if (rect.width <= 0) return;
        const frac = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
        engine.setReplayTime(frac * duration);
      };

      const onMouseMove = (e: MouseEvent) => {
        if (!dragging) return;
        scrubToClientX(e.clientX);
      };

      const onMouseUp = () => {
        dragging = false;
      };

      trackEl.addEventListener('mousedown', (e) => {
        if ((e.target as HTMLElement).closest('[data-marker-idx]')) return;
        dragging = true;
        scrubToClientX(e.clientX);
      });

      window.addEventListener('mousemove', onMouseMove);
      window.addEventListener('mouseup', onMouseUp);
      activeCleanupFns.push(() => {
        window.removeEventListener('mousemove', onMouseMove);
        window.removeEventListener('mouseup', onMouseUp);
      });
    }

    // Mistake marker click -> jump directly to marker timestamp
    container.querySelectorAll<HTMLElement>('[data-marker-idx]').forEach((markerEl) => {
      markerEl.addEventListener('click', (e) => {
        e.stopPropagation();
        const idx = Number(markerEl.dataset.markerIdx);
        const marker = selectedRun.markers[idx];
        if (!marker || !engine) return;
        engine.setReplayTime(marker.t);
        if (markerInfoEl) {
          markerInfoEl.textContent = `${marker.label}${marker.value ? ` (${marker.value})` : ''} @ ${formatTime(marker.t)}`;
        }
      });
    });

    // Sidebar run selection & delete handlers
    container.querySelectorAll<HTMLElement>('[data-run-select]').forEach((item) => {
      const selectThis = () => {
        const runId = item.dataset.runSelect;
        if (!runId || runId === selectedRunId) return;
        selectedRunId = runId;
        render();
      };
      item.addEventListener('click', selectThis);
      item.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          selectThis();
        }
      });
    });

    container.querySelectorAll<HTMLButtonElement>('[data-run-delete]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const runId = btn.dataset.runDelete;
        if (!runId) return;
        const targetRun = store.getState().runs.find((r) => r.id === runId);
        if (selectedRunId === runId) {
          selectedRunId = null;
        }
        store.deleteRun(runId);
        actions.notify(`Deleted replay "${targetRun?.scenarioName ?? 'Run'}".`);
        if (!unmounted) {
          render();
        }
      });
    });

    // Launch scenario in Trainer buttons
    const launchSelectedScenario = () => {
      actions.launchScenario(selectedRun.scenarioId);
    };
    container.querySelector('#replay-launch-scenario-top')?.addEventListener('click', launchSelectedScenario);
    container.querySelector('#replay-launch-scenario-btn')?.addEventListener('click', launchSelectedScenario);
  };

  render();

  return () => {
    unmounted = true;
    cleanupActiveHandlers();
    destroyEngine();
  };
}
