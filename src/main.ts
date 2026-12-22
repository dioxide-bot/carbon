import './styles/main.css';
import { store } from './state/store';
import { audioEngine } from './engine/AudioEngine';
import { cm360ToGameSens, getGameById } from './data/games';
import { analyzeSensFinderProfile } from './algorithms/SensFinder';
import { NavTab, RunTelemetry } from './types';
import { renderDashboardView } from './ui/DashboardView';
import { renderSensFinderView } from './ui/SensFinderView';
import { mountTrainerView, setTrainerLaunchContext } from './ui/TrainerView';
import { mountAnalysisReplayView, setSelectedReplayRunId } from './ui/AnalysisReplayView';
import { renderConverterView, renderOptionsView } from './ui/ConverterOptionsView';

interface NavItem {
  id: NavTab;
  label: string;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'sens-finder', label: 'Sensitivity Finder' },
  { id: 'trainer', label: 'Aim Trainer' },
  { id: 'analysis', label: 'Analysis & Replay' },
  { id: 'converter', label: 'Converter' },
  { id: 'options', label: 'Options' },
];

const BRAND_SVG = `
  <svg width="20" height="20" viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <path d="M16 3.5L27 9.85V22.15L16 28.5L5 22.15V9.85L16 3.5Z" stroke="#FF5A1F" stroke-width="2.2" stroke-linejoin="round" />
    <line x1="16" y1="6.5" x2="16" y2="11.2" stroke="#9AA7BA" stroke-width="1.6" stroke-linecap="round" />
    <line x1="16" y1="20.8" x2="16" y2="25.5" stroke="#9AA7BA" stroke-width="1.6" stroke-linecap="round" />
    <line x1="8" y1="16" x2="11.8" y2="16" stroke="#9AA7BA" stroke-width="1.6" stroke-linecap="round" />
    <line x1="20.2" y1="16" x2="24" y2="16" stroke="#9AA7BA" stroke-width="1.6" stroke-linecap="round" />
    <circle cx="16" cy="16" r="2.6" fill="#00D1FF" />
  </svg>
`;

function bootstrap(): void {
  const root = document.querySelector<HTMLElement>('#app');
  if (!root) return;

  root.innerHTML = `
    <div class="app-shell">
      <header class="topbar">
        <div class="brand" id="topbar-brand" role="button" tabindex="0" title="Return to Dashboard" style="cursor:pointer;">
          <div class="brand-mark">${BRAND_SVG}</div>
          <span class="brand-name">CARBON</span>
          <span class="brand-tag">AIM TELEMETRY</span>
        </div>

        <nav class="nav-strip" aria-label="Primary Navigation">
          ${NAV_ITEMS.map(
            (item) =>
              `<button type="button" class="nav-btn" data-tab="${item.id}">${item.label}</button>`
          ).join('')}
        </nav>

        <div class="topbar-meta">
          <button type="button" class="sens-pill" id="topbar-sens-pill" title="Open Multi-Game Sensitivity Converter"></button>
        </div>
      </header>

      <main class="main-wrap" id="carbon-main"></main>
    </div>

    <div
      id="carbon-toast"
      role="status"
      aria-live="polite"
      style="
        position: fixed;
        right: 20px;
        bottom: 20px;
        z-index: 80;
        max-width: 440px;
        display: flex;
        align-items: center;
        gap: 12px;
        padding: 11px 14px;
        border-radius: 9px;
        background: rgba(16, 20, 28, 0.96);
        backdrop-filter: blur(10px);
        border: 1px solid rgba(0, 209, 255, 0.42);
        box-shadow: 0 12px 32px rgba(0, 0, 0, 0.55);
        color: #f1f5f9;
        font-size: 12.5px;
        line-height: 1.45;
        opacity: 0;
        transform: translateY(12px);
        pointer-events: none;
        transition: opacity 0.2s ease, transform 0.2s ease;
      "
    >
      <span
        style="
          width: 7px;
          height: 7px;
          border-radius: 50%;
          background: #00d1ff;
          box-shadow: 0 0 8px rgba(0, 209, 255, 0.75);
          flex-shrink: 0;
        "
      ></span>
      <span id="carbon-toast-msg" style="flex:1;"></span>
      <button
        type="button"
        id="carbon-toast-action"
        class="btn btn-sm btn-cyan"
        style="display:none;flex-shrink:0;"
      ></button>
      <button
        type="button"
        id="carbon-toast-close"
        aria-label="Dismiss notification"
        style="
          background: transparent;
          border: none;
          color: #9aa7ba;
          cursor: pointer;
          font-size: 14px;
          line-height: 1;
          padding: 2px 4px;
          flex-shrink: 0;
        "
      >×</button>
    </div>
  `;

  const mainEl = root.querySelector<HTMLElement>('#carbon-main')!;
  const sensPillEl = root.querySelector<HTMLButtonElement>('#topbar-sens-pill')!;
  const brandEl = root.querySelector<HTMLElement>('#topbar-brand')!;
  const navBtns = Array.from(root.querySelectorAll<HTMLButtonElement>('.nav-btn'));

  const toastEl = root.querySelector<HTMLElement>('#carbon-toast')!;
  const toastMsgEl = root.querySelector<HTMLElement>('#carbon-toast-msg')!;
  const toastActionEl = root.querySelector<HTMLButtonElement>('#carbon-toast-action')!;
  const toastCloseEl = root.querySelector<HTMLButtonElement>('#carbon-toast-close')!;

  let activeCleanup: (() => void) | null = null;
  let lastRenderedTab: NavTab | null = null;
  let toastTimer: number | null = null;
  let toastActionHandler: (() => void) | null = null;

  const hideToast = (): void => {
    if (toastTimer !== null) {
      window.clearTimeout(toastTimer);
      toastTimer = null;
    }
    toastEl.style.opacity = '0';
    toastEl.style.transform = 'translateY(12px)';
    toastEl.style.pointerEvents = 'none';
    toastActionHandler = null;
  };

  const notify = (
    msg: string,
    action?: { label: string; onClick: () => void },
    durationMs = 4600
  ): void => {
    if (toastTimer !== null) {
      window.clearTimeout(toastTimer);
      toastTimer = null;
    }
    toastMsgEl.textContent = msg;
    if (action) {
      toastActionEl.textContent = action.label;
      toastActionEl.style.display = 'inline-flex';
      toastActionHandler = action.onClick;
    } else {
      toastActionEl.style.display = 'none';
      toastActionHandler = null;
    }
    toastEl.style.opacity = '1';
    toastEl.style.transform = 'translateY(0)';
    toastEl.style.pointerEvents = 'auto';
    toastTimer = window.setTimeout(hideToast, durationMs);
  };

  toastActionEl.addEventListener('click', () => {
    const fn = toastActionHandler;
    hideToast();
    if (fn) fn();
  });

  toastCloseEl.addEventListener('click', hideToast);

  const teardownActiveView = (): void => {
    if (activeCleanup) {
      activeCleanup();
      activeCleanup = null;
    }
  };

  const updateTopbar = (): void => {
    const state = store.getState();
    const { activeGameId, cm360, dpi } = state.settings;
    const game = getGameById(activeGameId);
    const gameSens = cm360ToGameSens(cm360, game.id, dpi);

    for (const btn of navBtns) {
      btn.classList.toggle('active', btn.dataset.tab === state.activeTab);
    }

    sensPillEl.innerHTML = `
      <span class="badge badge-orange" style="padding:1px 5px;font-size:10px;">${game.shortName}</span>
      <strong>${gameSens}</strong>
      <span class="text-muted mono">${dpi} DPI</span>
      <span class="text-muted">·</span>
      <span class="mono">${cm360} cm/360</span>
    `;
  };

  const launchScenario = (
    scenarioId: string,
    overrideCm360?: number,
    profileId?: string
  ): void => {
    setTrainerLaunchContext({
      scenarioId,
      overrideCm360,
      sensFinderProfileId: profileId,
    });
    if (store.getState().activeTab !== 'trainer') {
      store.setTab('trainer');
    } else {
      updateTopbar();
      renderCurrentTab(true);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const launchCalibrationRound = (
    scenarioId: string,
    cm360: number,
    profileId: string
  ): void => {
    launchScenario(scenarioId, cm360, profileId);
  };

  const openRunInReplay = (runId: string): void => {
    setSelectedReplayRunId(runId);
    if (store.getState().activeTab !== 'analysis') {
      store.setTab('analysis');
    } else {
      updateTopbar();
      renderCurrentTab(true);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const onRunFinished = (run: RunTelemetry): void => {
    if (run.sensFinderProfileId) {
      const profile = store
        .getState()
        .profiles.find((p) => p.id === run.sensFinderProfileId);
      if (profile) {
        const analysis = analyzeSensFinderProfile(profile);
        const game = getGameById(profile.gameId);
        const optGameSens = cm360ToGameSens(analysis.optimalCm360, profile.gameId, profile.dpi);
        if (store.getState().activeProfileId !== profile.id) {
          store.setActiveProfile(profile.id);
        }
        store.setTab('sens-finder');
        notify(
          `Calibration complete: Score ${run.score} · Acc ${run.accuracy}% · Dev ${run.pathDeviationDeg}° — New Optimal: ${optGameSens} ${game.shortName} (${analysis.optimalCm360} cm/360°)`,
          {
            label: 'Watch 3D Replay',
            onClick: () => openRunInReplay(run.id),
          },
          6800
        );
        return;
      }
    }

    notify(
      `Run complete: Score ${run.score} · Acc ${run.accuracy}% · Dev ${run.pathDeviationDeg}°`
    );
    openRunInReplay(run.id);
  };

  const renderCurrentTab = (forceRemount = false): void => {
    const tab = store.getState().activeTab;
    const isStatefulCanvasTab = tab === 'trainer' || tab === 'analysis';

    // Preserve active 3D Arena / Replay canvas on in-place store updates unless tab changed or forced
    if (isStatefulCanvasTab && !forceRemount && lastRenderedTab === tab) {
      return;
    }

    teardownActiveView();
    lastRenderedTab = tab;

    switch (tab) {
      case 'dashboard':
        renderDashboardView(mainEl, { launchScenario, openRunInReplay });
        break;
      case 'sens-finder':
        renderSensFinderView(mainEl, {
          launchCalibrationRound,
          notify: (msg: string) => notify(msg),
        });
        break;
      case 'trainer':
        activeCleanup = mountTrainerView(mainEl, {
          onRunFinished,
          notify: (msg: string) => notify(msg),
        });
        break;
      case 'analysis':
        activeCleanup = mountAnalysisReplayView(mainEl, {
          launchScenario,
          notify: (msg: string) => notify(msg),
        });
        break;
      case 'converter':
        renderConverterView(mainEl, {
          notify: (msg: string) => notify(msg),
        });
        break;
      case 'options':
        renderOptionsView(mainEl, {
          notify: (msg: string) => notify(msg),
        });
        break;
    }
  };

  // Topbar event listeners
  for (const btn of navBtns) {
    btn.addEventListener('click', () => {
      const tab = btn.dataset.tab as NavTab | undefined;
      if (!tab) return;
      audioEngine.playUiClick(store.getState().settings.audio);
      if (store.getState().activeTab !== tab) {
        store.setTab(tab);
      }
    });
  }

  const goDashboard = (): void => {
    audioEngine.playUiClick(store.getState().settings.audio);
    if (store.getState().activeTab !== 'dashboard') {
      store.setTab('dashboard');
    }
  };
  brandEl.addEventListener('click', goDashboard);
  brandEl.addEventListener('keydown', (e: KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      goDashboard();
    }
  });

  sensPillEl.addEventListener('click', () => {
    audioEngine.playUiClick(store.getState().settings.audio);
    if (store.getState().activeTab !== 'converter') {
      store.setTab('converter');
    }
  });

  store.subscribe(() => {
    updateTopbar();
    renderCurrentTab(false);
  });

  window.addEventListener('beforeunload', teardownActiveView);

  // Initial mount
  updateTopbar();
  renderCurrentTab(true);
}

bootstrap();
