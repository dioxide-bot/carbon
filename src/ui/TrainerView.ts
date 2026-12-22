import { store } from '../state/store';
import { ArenaEngine, LiveHudState } from '../engine/ArenaEngine';
import { DAILY_ROUTINES } from '../data/scenarios';
import { PathAssistMode, RunTelemetry, ScenarioCategory, ScenarioConfig } from '../types';
import { cm360ToGameSens, getGameById } from '../data/games';

export interface TrainerLaunchContext {
  scenarioId: string;
  overrideCm360?: number;
  sensFinderProfileId?: string;
  autoStart?: boolean;
}

type TrainerSubTab = 'library' | 'smart-play' | 'routines' | 'creator';

let activeSubTab: TrainerSubTab = 'library';
let activeCategory: 'all' | ScenarioCategory = 'all';
let searchQuery = '';
let selectedScenarioId = 'boxed-microflicks';
let activeOverrideCm360: number | undefined = undefined;
let activeSfProfileId: string | undefined = undefined;
let smartPickCache: { scenario: ScenarioConfig; reason: string } | null = null;

export function setTrainerLaunchContext(ctx: TrainerLaunchContext): void {
  selectedScenarioId = ctx.scenarioId;
  activeOverrideCm360 = ctx.overrideCm360;
  activeSfProfileId = ctx.sensFinderProfileId;
}

export function mountTrainerView(
  container: HTMLElement,
  callbacks: {
    onRunFinished: (run: RunTelemetry) => void;
    notify: (msg: string) => void;
  }
): () => void {
  let engine: ArenaEngine | null = null;

  const render = (startImmediately = false) => {
    const state = store.getState();
    const scenarios = store.getAllScenarios();
    const currentSc = store.getScenarioById(selectedScenarioId);
    const activeCm = activeOverrideCm360 ?? state.settings.cm360;
    const game = getGameById(state.settings.activeGameId);
    const gameSens = cm360ToGameSens(activeCm, game.id, state.settings.dpi);

    if (!smartPickCache) {
      smartPickCache = store.getSmartPlayRecommendation();
    }

    const filtered = scenarios.filter((s) => {
      if (activeCategory !== 'all' && s.category !== activeCategory) return false;
      if (searchQuery && !`${s.name} ${s.description} ${s.category}`.toLowerCase().includes(searchQuery.toLowerCase())) {
        return false;
      }
      return true;
    });

    if (engine) {
      engine.destroy();
      engine = null;
    }

    container.innerHTML = `
      <div class="page-header">
        <div>
          <h1 class="page-title">3D Aim Trainer ${activeSfProfileId ? '<span class="badge badge-cyan" style="vertical-align:middle;margin-left:8px;">CALIBRATION ROUND</span>' : ''}</h1>
          <p class="page-subtitle">
            Active Scenario: <strong style="color:var(--text-primary);">${currentSc.name}</strong>
            · ${activeCm} cm/360° (${gameSens} ${game.shortName} @ ${state.settings.dpi} DPI)
          </p>
        </div>
        <div class="row">
          <select class="select" id="tr-path-assist" style="width:auto;" title="Mouse Path Assistance Overlay">
            <option value="off" ${state.settings.visual.pathAssistMode === 'off' ? 'selected' : ''}>Path Assist: Off</option>
            <option value="optimal" ${state.settings.visual.pathAssistMode === 'optimal' ? 'selected' : ''}>Optimal Shortest Path</option>
            <option value="simple" ${state.settings.visual.pathAssistMode === 'simple' ? 'selected' : ''}>Simple Target Line</option>
            <option value="static" ${state.settings.visual.pathAssistMode === 'static' ? 'selected' : ''}>Static Reality Check</option>
            <option value="predict" ${state.settings.visual.pathAssistMode === 'predict' ? 'selected' : ''}>Predict Target Movement</option>
          </select>
          <button class="btn btn-sm ${state.settings.visual.showPlayerTrail ? 'btn-cyan' : ''}" id="tr-trail-btn">Trail</button>
          <button class="btn btn-sm ${state.settings.audio.metronomeEnabled ? 'btn-cyan' : ''}" id="tr-metro-btn">Metronome ${state.settings.audio.metronomeBpm} BPM</button>
          <button class="btn btn-sm ${state.settings.visual.sensRandomizerEnabled ? 'btn-cyan' : ''}" id="tr-rand-btn">Sens Randomizer ±${state.settings.visual.sensRandomizerPct}%</button>
        </div>
      </div>

      <div class="arena-shell" style="margin-bottom: 18px;">
        <canvas class="arena-canvas" id="carbon-arena-canvas"></canvas>

        <div class="arena-hud-top">
          <div class="hud-pill" id="hud-left">
            <span>SCORE <strong class="text-orange" id="hud-score">0</strong></span>
            <span>ACC <strong class="text-cyan" id="hud-acc">100%</strong></span>
            <span>KILLS <strong class="text-green" id="hud-kills">0</strong></span>
            <span id="hud-ammo-wrap" style="display:none;">AMMO <strong id="hud-ammo">0</strong></span>
          </div>

          <div class="hud-pill" id="hud-center">
            <strong id="hud-timer" style="font-size:15px;">${currentSc.durationSec.toFixed(1)}s</strong>
          </div>

          <div class="hud-pill" id="hud-right">
            <span class="text-muted">cm/360</span> <strong id="hud-cm">${activeCm}</strong>
            <button class="btn btn-sm" id="hud-mode-btn" title="Switch between true FPS Pointer Lock and Direct Aim fallback">Mode: FPS Lock</button>
            <button class="btn btn-sm btn-danger" id="hud-finish-btn" style="display:none;">Finish &amp; Analyze</button>
          </div>
        </div>

        <div class="arena-overlay" id="arena-start-overlay">
          <span class="badge badge-orange">${currentSc.category.toUpperCase()} · ${currentSc.mode.toUpperCase()} · ${currentSc.durationSec}s</span>
          <h3>${currentSc.name}</h3>
          <p>${currentSc.description}</p>
          <div class="row">
            <button class="btn btn-primary" id="arena-play-lock">Start FPS Pointer Lock</button>
            <button class="btn btn-cyan" id="arena-play-direct">Start Direct Cursor Mode</button>
          </div>
          <span style="font-size:11.5px;color:var(--text-muted);">Press <kbd>R</kbd> to quick-restart · <kbd>ESC</kbd> to release cursor · ${currentSc.mode === 'click' ? 'Left-click to shoot' : 'Hold Left-click to track/switch'}</span>
        </div>
      </div>

      <div class="row-between" style="margin-bottom: 14px;">
        <div class="chip-bar">
          <button class="chip ${activeSubTab === 'library' ? 'active' : ''}" data-subtab="library">Scenario Library (${scenarios.length})</button>
          <button class="chip ${activeSubTab === 'smart-play' ? 'active' : ''}" data-subtab="smart-play">Smart Play</button>
          <button class="chip ${activeSubTab === 'routines' ? 'active' : ''}" data-subtab="routines">Daily Routines</button>
          <button class="chip ${activeSubTab === 'creator' ? 'active' : ''}" data-subtab="creator">Scenario Creator</button>
        </div>
        ${
          activeSubTab === 'library'
            ? `
          <div class="row">
            <input type="text" class="input" id="tr-search" placeholder="Search scenarios..." value="${searchQuery}" style="width:200px;padding:6px 10px;" />
            <div class="chip-bar">
              ${(['all', 'flicking', 'tracking', 'switching', 'special'] as const)
                .map(
                  (c) =>
                    `<button class="chip ${activeCategory === c ? 'active' : ''}" data-cat="${c}">${c === 'all' ? 'All' : c[0].toUpperCase() + c.slice(1)}</button>`
                )
                .join('')}
            </div>
          </div>
        `
            : ''
        }
      </div>

      <div id="trainer-sub-content">
        ${
          activeSubTab === 'library'
            ? renderLibraryGrid(filtered, currentSc.id, state.likedScenarioIds, state.dislikedScenarioIds)
            : activeSubTab === 'smart-play'
              ? renderSmartPlayPanel(smartPickCache)
              : activeSubTab === 'routines'
                ? renderRoutinesPanel()
                : renderCreatorPanel()
        }
      </div>
    `;

    // Initialize 3D ArenaEngine
    const canvas = container.querySelector<HTMLCanvasElement>('#carbon-arena-canvas')!;
    const overlay = container.querySelector<HTMLElement>('#arena-start-overlay')!;
    const hudScore = container.querySelector<HTMLElement>('#hud-score')!;
    const hudAcc = container.querySelector<HTMLElement>('#hud-acc')!;
    const hudKills = container.querySelector<HTMLElement>('#hud-kills')!;
    const hudTimer = container.querySelector<HTMLElement>('#hud-timer')!;
    const hudCm = container.querySelector<HTMLElement>('#hud-cm')!;
    const hudAmmoWrap = container.querySelector<HTMLElement>('#hud-ammo-wrap')!;
    const hudAmmo = container.querySelector<HTMLElement>('#hud-ammo')!;
    const hudModeBtn = container.querySelector<HTMLButtonElement>('#hud-mode-btn')!;
    const hudFinishBtn = container.querySelector<HTMLButtonElement>('#hud-finish-btn')!;

    engine = new ArenaEngine(canvas, state.settings, {
      onHudUpdate: (hud: LiveHudState) => {
        hudScore.textContent = String(hud.score);
        hudAcc.textContent = `${hud.accuracy}%`;
        hudKills.textContent = String(hud.kills);
        hudTimer.textContent = `${hud.timeLeft.toFixed(1)}s`;
        hudCm.textContent = String(hud.effectiveCm360);
        hudModeBtn.textContent = hud.controlMode === 'pointer-lock' ? 'Mode: FPS Lock' : 'Mode: Direct Aim';
        hudFinishBtn.style.display = hud.running ? 'inline-flex' : 'none';
        if (hud.maxAmmo > 0) {
          hudAmmoWrap.style.display = 'inline';
          hudAmmo.textContent = `${hud.ammo}/${hud.maxAmmo}`;
        } else {
          hudAmmoWrap.style.display = 'none';
        }
      },
      onRunComplete: (run: RunTelemetry) => {
        store.recordRun(run);
        activeOverrideCm360 = undefined;
        activeSfProfileId = undefined;
        callbacks.onRunFinished(run);
      },
    });

    const beginRun = (mode: 'pointer-lock' | 'direct') => {
      if (!engine) return;
      engine.setControlMode(mode);
      overlay.classList.add('hidden');
      engine.startScenario(currentSc, activeCm, activeSfProfileId);
      if (mode === 'pointer-lock') {
        engine.requestLock();
      }
    };

    container.querySelector('#arena-play-lock')?.addEventListener('click', () => beginRun('pointer-lock'));
    container.querySelector('#arena-play-direct')?.addEventListener('click', () => beginRun('direct'));

    hudModeBtn.addEventListener('click', () => {
      if (!engine) return;
      const next = hudModeBtn.textContent?.includes('FPS') ? 'direct' : 'pointer-lock';
      engine.setControlMode(next);
    });

    hudFinishBtn.addEventListener('click', () => {
      engine?.stopScenario(true);
    });

    // Live trainer modifiers
    container.querySelector('#tr-path-assist')?.addEventListener('change', (e) => {
      const val = (e.target as HTMLSelectElement).value as PathAssistMode;
      store.updateVisual({ pathAssistMode: val });
      engine?.updateSettings(store.getState().settings);
    });

    container.querySelector('#tr-trail-btn')?.addEventListener('click', () => {
      store.updateVisual({ showPlayerTrail: !store.getState().settings.visual.showPlayerTrail });
      render(false);
    });

    container.querySelector('#tr-metro-btn')?.addEventListener('click', () => {
      store.updateAudio({ metronomeEnabled: !store.getState().settings.audio.metronomeEnabled });
      render(false);
    });

    container.querySelector('#tr-rand-btn')?.addEventListener('click', () => {
      store.updateVisual({ sensRandomizerEnabled: !store.getState().settings.visual.sensRandomizerEnabled });
      render(false);
    });

    // Subtab navigation
    container.querySelectorAll<HTMLButtonElement>('[data-subtab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeSubTab = btn.dataset.subtab as TrainerSubTab;
        render(false);
      });
    });

    // Category filter & search
    container.querySelectorAll<HTMLButtonElement>('[data-cat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeCategory = btn.dataset.cat as 'all' | ScenarioCategory;
        render(false);
      });
    });

    const searchInput = container.querySelector<HTMLInputElement>('#tr-search');
    searchInput?.addEventListener('input', (e) => {
      searchQuery = (e.target as HTMLInputElement).value;
      const gridWrap = container.querySelector('#trainer-sub-content');
      if (gridWrap) {
        const nextList = store.getAllScenarios().filter((s) => {
          if (activeCategory !== 'all' && s.category !== activeCategory) return false;
          if (searchQuery && !`${s.name} ${s.description} ${s.category}`.toLowerCase().includes(searchQuery.toLowerCase())) {
            return false;
          }
          return true;
        });
        gridWrap.innerHTML = renderLibraryGrid(
          nextList,
          selectedScenarioId,
          store.getState().likedScenarioIds,
          store.getState().dislikedScenarioIds
        );
        bindLibraryButtons();
      }
    });

    const bindLibraryButtons = () => {
      container.querySelectorAll<HTMLButtonElement>('[data-play-scenario]').forEach((btn) => {
        btn.addEventListener('click', () => {
          selectedScenarioId = btn.dataset.playScenario!;
          activeOverrideCm360 = undefined;
          activeSfProfileId = undefined;
          render(false);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        });
      });
      container.querySelectorAll<HTMLButtonElement>('[data-like-sc]').forEach((btn) => {
        btn.addEventListener('click', () => {
          store.toggleLikeScenario(btn.dataset.likeSc!);
          render(false);
        });
      });
      container.querySelectorAll<HTMLButtonElement>('[data-dislike-sc]').forEach((btn) => {
        btn.addEventListener('click', () => {
          store.toggleDislikeScenario(btn.dataset.dislikeSc!);
          render(false);
        });
      });
      container.querySelectorAll<HTMLButtonElement>('[data-del-custom]').forEach((btn) => {
        btn.addEventListener('click', () => {
          store.deleteCustomScenario(btn.dataset.delCustom!);
          render(false);
        });
      });
    };
    bindLibraryButtons();

    // Smart Play bindings
    container.querySelector('#sp-play-now')?.addEventListener('click', () => {
      if (!smartPickCache) return;
      selectedScenarioId = smartPickCache.scenario.id;
      activeOverrideCm360 = undefined;
      activeSfProfileId = undefined;
      render(false);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
    container.querySelector('#sp-next')?.addEventListener('click', () => {
      smartPickCache = store.getSmartPlayRecommendation(smartPickCache?.scenario.id);
      render(false);
    });

    // Creator form submit
    container.querySelector('#creator-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const fd = new FormData(e.target as HTMLFormElement);
      const customSc: ScenarioConfig = {
        id: `custom-${Date.now()}`,
        name: String(fd.get('name') || 'Custom CARBON Drill').trim(),
        category: (fd.get('category') as ScenarioCategory) || 'flicking',
        description: String(fd.get('description') || 'User-created custom scenario.').trim(),
        durationSec: Math.max(10, Math.min(180, Number(fd.get('durationSec')) || 45)),
        mode: (fd.get('mode') as ScenarioConfig['mode']) || 'click',
        targetShape: (fd.get('targetShape') as ScenarioConfig['targetShape']) || 'sphere',
        targetRadius: Math.max(0.22, Math.min(1.4, Number(fd.get('targetRadius')) || 0.52)),
        targetCount: Math.max(1, Math.min(12, Number(fd.get('targetCount')) || 4)),
        targetHp: Math.max(1, Number(fd.get('targetHp')) || 1),
        moveSpeed: Math.max(0, Math.min(15, Number(fd.get('moveSpeed')) || 0)),
        strafePattern: (fd.get('strafePattern') as ScenarioConfig['strafePattern']) || 'static',
        gravity: Number(fd.get('gravity')) || 0,
        bounciness: Number(fd.get('bounciness')) || 0.9,
        spawnWidth: Math.max(6, Math.min(24, Number(fd.get('spawnWidth')) || 15)),
        spawnHeight: Math.max(3, Math.min(11, Number(fd.get('spawnHeight')) || 7)),
        spawnDepth: 16,
        magazineSize: Math.max(0, Number(fd.get('magazineSize')) || 0),
        reloadOnKill: fd.get('reloadOnKill') === 'on',
        difficulty: 'Intermediate',
        recommendedGames: ['carbon'],
        isCustom: true,
      };
      store.addCustomScenario(customSc);
      selectedScenarioId = customSc.id;
      activeSubTab = 'library';
      callbacks.notify(`Saved & loaded custom scenario "${customSc.name}".`);
      render(false);
    });

    if (startImmediately) {
      beginRun('direct');
    }
  };

  render(false);

  return () => {
    if (engine) {
      engine.destroy();
      engine = null;
    }
  };
}

function renderLibraryGrid(
  scenarios: ScenarioConfig[],
  selectedId: string,
  liked: string[],
  disliked: string[]
): string {
  if (scenarios.length === 0) {
    return `<div class="empty-chart"><div class="empty-chart-title">No matching scenarios</div></div>`;
  }
  return `
    <div class="grid-3">
      ${scenarios
        .map((sc) => {
          const isSel = sc.id === selectedId;
          const isLiked = liked.includes(sc.id);
          const isDisliked = disliked.includes(sc.id);
          return `
          <div class="scenario-card" style="${isSel ? 'border-color:var(--accent-orange);' : ''}">
            <div class="stack-sm">
              <div class="row-between">
                <span class="badge ${sc.category === 'flicking' ? 'badge-orange' : sc.category === 'tracking' ? 'badge-cyan' : sc.category === 'switching' ? 'badge-green' : 'badge-amber'}">${sc.category.toUpperCase()}</span>
                <div class="row" style="gap:4px;">
                  <span class="badge">${sc.difficulty}</span>
                  ${sc.isCustom ? `<button class="btn btn-ghost btn-sm text-red" data-del-custom="${sc.id}" title="Delete custom scenario">×</button>` : ''}
                </div>
              </div>
              <div class="scenario-card-title">${sc.name}</div>
              <div class="scenario-card-desc">${sc.description}</div>
            </div>
            <div class="row-between" style="padding-top:6px;border-top:1px solid var(--border-subtle);">
              <div class="row" style="gap:4px;">
                <button class="btn btn-ghost btn-sm ${isLiked ? 'text-green' : ''}" data-like-sc="${sc.id}" title="Like for Smart Play">▲</button>
                <button class="btn btn-ghost btn-sm ${isDisliked ? 'text-red' : ''}" data-dislike-sc="${sc.id}" title="Skip in Smart Play">▼</button>
                <span class="mono text-muted" style="font-size:11.5px;">${sc.durationSec}s · ${sc.targetShape}</span>
              </div>
              <button class="btn btn-sm ${isSel ? 'btn-primary' : ''}" data-play-scenario="${sc.id}">${isSel ? 'Loaded' : 'Load'}</button>
            </div>
          </div>
        `;
        })
        .join('')}
    </div>
  `;
}

function renderSmartPlayPanel(pick: { scenario: ScenarioConfig; reason: string }): string {
  return `
    <div class="card grid-main-side" style="align-items:center;">
      <div class="stack-md">
        <div class="row">
          <span class="badge badge-orange">SMART PLAY ENGINE</span>
          <span class="badge">${pick.scenario.category.toUpperCase()}</span>
          <span class="badge">${pick.scenario.difficulty}</span>
        </div>
        <h2 style="font-size:22px;font-weight:800;">${pick.scenario.name}</h2>
        <p style="color:var(--text-secondary);">${pick.scenario.description}</p>
        <div class="notice notice-info">
          <strong>Why CARBON picked this:</strong> ${pick.reason}
        </div>
        <div class="row">
          <button class="btn btn-primary" id="sp-play-now">Load into Arena</button>
          <button class="btn" id="sp-next">Next Recommendation →</button>
        </div>
      </div>
      <div class="stack-sm" style="padding:16px;background:var(--bg-obsidian);border:1px solid var(--border-subtle);border-radius:10px;">
        <div class="card-title">Scenario Spec</div>
        <div class="row-between"><span class="text-muted">Mode</span><strong class="mono">${pick.scenario.mode.toUpperCase()}</strong></div>
        <div class="row-between"><span class="text-muted">Target Count</span><strong class="mono">${pick.scenario.targetCount}</strong></div>
        <div class="row-between"><span class="text-muted">Movement</span><strong class="mono">${pick.scenario.strafePattern.toUpperCase()}</strong></div>
        <div class="row-between"><span class="text-muted">Target Radius</span><strong class="mono">${pick.scenario.targetRadius} u</strong></div>
        <div class="row-between"><span class="text-muted">Round Length</span><strong class="mono">${pick.scenario.durationSec} s</strong></div>
      </div>
    </div>
  `;
}

function renderRoutinesPanel(): string {
  return `
    <div class="grid-2">
      ${DAILY_ROUTINES.map(
        (rt) => `
        <div class="card stack-md">
          <div class="row-between">
            <div>
              <h3 style="font-size:16px;font-weight:700;">${rt.name}</h3>
              <div style="font-size:12px;color:var(--text-secondary);">${rt.subtitle}</div>
            </div>
            <span class="badge badge-cyan mono">${rt.estimatedMin} MIN</span>
          </div>
          <div class="notice notice-info" style="font-size:12px;">
            <strong>Warmup Cue:</strong> ${rt.warmupTip}
          </div>
          <div class="stack-sm">
            ${rt.steps
              .map((st, idx) => {
                const sc = store.getScenarioById(st.scenarioId);
                return `
                <div class="row-between" style="padding:7px 10px;background:var(--bg-obsidian);border-radius:6px;border:1px solid var(--border-subtle);">
                  <span style="font-size:12.5px;"><span class="mono text-muted">0${idx + 1}.</span> <strong>${sc.name}</strong> <span class="text-muted">× ${st.rounds}</span></span>
                  <button class="btn btn-sm" data-play-scenario="${sc.id}">Load</button>
                </div>
              `;
              })
              .join('')}
          </div>
        </div>
      `
      ).join('')}
    </div>
  `;
}

function renderCreatorPanel(): string {
  return `
    <form class="card stack-md" id="creator-form">
      <div class="row-between">
        <div>
          <h3 style="font-size:16px;font-weight:700;">Custom Scenario Creator</h3>
          <p style="font-size:12.5px;color:var(--text-secondary);">Build custom static, tracking, target-switching, or bouncy gravity popcorn scenarios.</p>
        </div>
        <button type="submit" class="btn btn-primary">Save &amp; Load Scenario</button>
      </div>
      <div class="grid-3">
        <div class="field">
          <label>Scenario Name</label>
          <input name="name" class="input" required placeholder="e.g. Popcorn Micro-Bounce" />
        </div>
        <div class="field">
          <label>Category</label>
          <select name="category" class="select">
            <option value="flicking">Flicking</option>
            <option value="tracking">Tracking</option>
            <option value="switching">Target Switching</option>
            <option value="special">Special Technique</option>
          </select>
        </div>
        <div class="field">
          <label>Scoring Mode</label>
          <select name="mode" class="select">
            <option value="click">Click Timing (1-shot)</option>
            <option value="track">Continuous Tracking</option>
            <option value="switch">Target Switching (Multi-HP)</option>
          </select>
        </div>
      </div>
      <div class="grid-4">
        <div class="field">
          <label>Target Shape</label>
          <select name="targetShape" class="select">
            <option value="sphere">3D Sphere</option>
            <option value="headshot">Headshot Silhouette</option>
            <option value="capsule">Strafe Capsule</option>
          </select>
        </div>
        <div class="field">
          <label>Movement Pattern</label>
          <select name="strafePattern" class="select">
            <option value="static">Static</option>
            <option value="linear">Linear Strafe</option>
            <option value="arc">Smooth Arc</option>
            <option value="reactive">Reactive ADAD</option>
            <option value="popcorn">Popcorn Gravity Bounce</option>
          </select>
        </div>
        <div class="field">
          <label>Target Radius (0.25–1.2)</label>
          <input name="targetRadius" type="number" step="0.05" value="0.5" class="input mono" />
        </div>
        <div class="field">
          <label>Active Targets (1–10)</label>
          <input name="targetCount" type="number" min="1" max="10" value="4" class="input mono" />
        </div>
      </div>
      <div class="grid-4">
        <div class="field">
          <label>Move Speed (u/s)</label>
          <input name="moveSpeed" type="number" step="0.5" value="3.5" class="input mono" />
        </div>
        <div class="field">
          <label>Gravity (for Popcorn)</label>
          <input name="gravity" type="number" step="0.5" value="0" class="input mono" />
        </div>
        <div class="field">
          <label>Wall Bounciness (0.5–1.0)</label>
          <input name="bounciness" type="number" step="0.05" value="0.9" class="input mono" />
        </div>
        <div class="field">
          <label>Target HP (1 or 20+)</label>
          <input name="targetHp" type="number" min="1" value="1" class="input mono" />
        </div>
      </div>
      <div class="grid-4">
        <div class="field">
          <label>Duration (sec)</label>
          <input name="durationSec" type="number" min="10" max="120" value="45" class="input mono" />
        </div>
        <div class="field">
          <label>Spawn Width</label>
          <input name="spawnWidth" type="number" min="6" max="24" value="16" class="input mono" />
        </div>
        <div class="field">
          <label>Magazine Size (0 = Inf)</label>
          <input name="magazineSize" type="number" min="0" max="60" value="0" class="input mono" />
        </div>
        <div class="field" style="justify-content:flex-end;">
          <label style="justify-content:flex-start;gap:8px;cursor:pointer;padding:8px 0;">
            <input name="reloadOnKill" type="checkbox" checked />
            Reload Magazine on Kill
          </label>
        </div>
      </div>
      <div class="field">
        <label>Description</label>
        <input name="description" class="input" placeholder="Describe what aiming skill this scenario isolates..." />
      </div>
    </form>
  `;
}
