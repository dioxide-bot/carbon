import {
  AppSettings,
  AppState,
  NavTab,
  RunTelemetry,
  ScenarioConfig,
  SensFinderProfile,
} from '../types';
import { BUILTIN_SCENARIOS, createSeedDemoData } from '../data/scenarios';
import { getGameById } from '../data/games';

const STORAGE_KEY = 'carbon_aim_suite_v1';

export const DEFAULT_SETTINGS: AppSettings = {
  activeGameId: 'valorant',
  dpi: 800,
  cm360: 35.2,
  adsMultiplier: 1.0,
  crosshair: {
    color: '#00FF9C',
    opacity: 0.95,
    length: 5,
    thickness: 1,
    offset: 3,
    centerDot: true,
    dotSize: 1,
    outline: true,
    outlineOpacity: 0.85,
    tShape: false,
  },
  audio: {
    masterVolume: 0.55,
    hitSound: 'carbon',
    killChime: true,
    pitchRamp: true,
    metronomeEnabled: false,
    metronomeBpm: 110,
    uiSfx: true,
  },
  visual: {
    fov: 103.0,
    fovType: 'valorant',
    stretchedAspect: '16:9',
    arenaBg: '#0B0E14',
    wallColor: '#131823',
    gridColor: 'rgba(130, 152, 188, 0.14)',
    targetColor: '#FF5A1F',
    targetHitColor: '#00D1FF',
    pathAssistMode: 'off',
    showPlayerTrail: false,
    showHudStats: true,
    sensRandomizerEnabled: false,
    sensRandomizerPct: 12,
  },
};

function createInitialState(): AppState {
  const demo = createSeedDemoData();
  return {
    activeTab: 'dashboard',
    profiles: demo.profiles,
    activeProfileId: demo.profiles[0].id,
    runs: demo.runs,
    customScenarios: [],
    likedScenarioIds: ['boxed-microflicks', 'smoothness-sphere'],
    dislikedScenarioIds: [],
    dailyStreak: 4,
    totalPlaySec: 2340,
    settings: structuredClone(DEFAULT_SETTINGS),
    hasDemoData: true,
  };
}

class CarbonStore {
  private state: AppState;
  private listeners = new Set<() => void>();

  constructor() {
    this.state = this.load();
  }

  private load(): AppState {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return createInitialState();
      const parsed = JSON.parse(raw) as Partial<AppState>;
      const base = createInitialState();
      return {
        ...base,
        ...parsed,
        settings: {
          ...base.settings,
          ...(parsed.settings || {}),
          crosshair: { ...base.settings.crosshair, ...(parsed.settings?.crosshair || {}) },
          audio: { ...base.settings.audio, ...(parsed.settings?.audio || {}) },
          visual: { ...base.settings.visual, ...(parsed.settings?.visual || {}) },
        },
      };
    } catch {
      return createInitialState();
    }
  }

  private save(): void {
    try {
      // Limit saved replay frames to keep localStorage fast and compact (< 3MB)
      const trimmedRuns = this.state.runs.slice(0, 40).map((r, idx) =>
        idx < 12 ? r : { ...r, frames: r.frames.slice(0, 120) }
      );
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...this.state, runs: trimmedRuns }));
    } catch {
      // Ignore storage quota errors gracefully
    }
  }

  public getState(): AppState {
    return this.state;
  }

  public subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private notify(): void {
    this.save();
    for (const fn of this.listeners) fn();
  }

  public setTab(tab: NavTab): void {
    this.state.activeTab = tab;
    this.notify();
  }

  public getAllScenarios(): ScenarioConfig[] {
    return [...this.state.customScenarios, ...BUILTIN_SCENARIOS];
  }

  public getScenarioById(id: string): ScenarioConfig {
    return this.getAllScenarios().find((s) => s.id === id) || BUILTIN_SCENARIOS[0];
  }

  public getActiveProfile(): SensFinderProfile {
    return (
      this.state.profiles.find((p) => p.id === this.state.activeProfileId) ||
      this.state.profiles[0]
    );
  }

  public setActiveProfile(id: string): void {
    if (this.state.profiles.some((p) => p.id === id)) {
      this.state.activeProfileId = id;
      const prof = this.getActiveProfile();
      this.state.settings.activeGameId = prof.gameId;
      this.state.settings.dpi = prof.dpi;
      this.notify();
    }
  }

  public createProfile(name: string, gameId: string, dpi: number, minCm: number, maxCm: number): SensFinderProfile {
    const game = getGameById(gameId);
    const prof: SensFinderProfile = {
      id: `profile-${Date.now()}`,
      name: name.trim() || `${game.name} Profile`,
      gameId,
      dpi,
      minCm360: Math.min(minCm, maxCm - 4),
      maxCm360: Math.max(maxCm, minCm + 4),
      dataFalloff: 0.08,
      formulaPreset: gameId === 'apex' || gameId === 'overwatch2' ? 'tracking' : 'tacfps',
      customFormula: 'score * 0.35 + accuracy * 0.30 - deviation * 0.20 - overshoot * 0.15',
      scenarioIds: [...game.playlistScenarioIds],
      rounds: [],
      createdAt: Date.now(),
    };
    this.state.profiles.unshift(prof);
    this.state.activeProfileId = prof.id;
    this.notify();
    return prof;
  }

  public updateProfile(id: string, patch: Partial<SensFinderProfile>): void {
    const idx = this.state.profiles.findIndex((p) => p.id === id);
    if (idx === -1) return;
    this.state.profiles[idx] = { ...this.state.profiles[idx], ...patch };
    this.notify();
  }

  public deleteSensRound(profileId: string, roundId: string): void {
    const prof = this.state.profiles.find((p) => p.id === profileId);
    if (!prof) return;
    prof.rounds = prof.rounds.filter((r) => r.id !== roundId);
    this.notify();
  }

  public recordRun(run: RunTelemetry): void {
    this.state.runs.unshift(run);
    this.state.totalPlaySec += Math.round(
      run.frames.length > 0 ? run.frames[run.frames.length - 1].t : 45
    );

    if (run.sensFinderProfileId) {
      const prof = this.state.profiles.find((p) => p.id === run.sensFinderProfileId);
      if (prof) {
        prof.rounds.push({
          id: `sfr-${Date.now()}`,
          runId: run.id,
          timestamp: run.timestamp,
          scenarioId: run.scenarioId,
          scenarioName: run.scenarioName,
          cm360: run.cm360,
          score: run.score,
          accuracy: run.accuracy,
          pathDeviationDeg: run.pathDeviationDeg,
          overshootPct: run.overshootPct,
          undershootPct: run.undershootPct,
          smoothnessPct: run.smoothnessPct,
          avgTtkMs: run.avgTtkMs,
          efficiencyPct: run.efficiencyPct,
        });
      }
    }
    this.notify();
  }

  public deleteRun(runId: string): void {
    this.state.runs = this.state.runs.filter((r) => r.id !== runId);
    // Keep sensitivity finder synced cleanly without corrupting profiles (Oblivity QoL fix)
    for (const p of this.state.profiles) {
      p.rounds = p.rounds.filter((rd) => rd.runId !== runId);
    }
    this.notify();
  }

  public addCustomScenario(sc: ScenarioConfig): void {
    this.state.customScenarios.unshift(sc);
    this.notify();
  }

  public deleteCustomScenario(id: string): void {
    this.state.customScenarios = this.state.customScenarios.filter((s) => s.id !== id);
    this.notify();
  }

  public toggleLikeScenario(id: string): void {
    this.state.dislikedScenarioIds = this.state.dislikedScenarioIds.filter((x) => x !== id);
    if (this.state.likedScenarioIds.includes(id)) {
      this.state.likedScenarioIds = this.state.likedScenarioIds.filter((x) => x !== id);
    } else {
      this.state.likedScenarioIds.push(id);
    }
    this.notify();
  }

  public toggleDislikeScenario(id: string): void {
    this.state.likedScenarioIds = this.state.likedScenarioIds.filter((x) => x !== id);
    if (this.state.dislikedScenarioIds.includes(id)) {
      this.state.dislikedScenarioIds = this.state.dislikedScenarioIds.filter((x) => x !== id);
    } else {
      this.state.dislikedScenarioIds.push(id);
    }
    this.notify();
  }

  public updateSettings(patch: Partial<AppSettings>): void {
    this.state.settings = { ...this.state.settings, ...patch };
    this.notify();
  }

  public updateCrosshair(patch: Partial<AppSettings['crosshair']>): void {
    this.state.settings.crosshair = { ...this.state.settings.crosshair, ...patch };
    this.notify();
  }

  public updateAudio(patch: Partial<AppSettings['audio']>): void {
    this.state.settings.audio = { ...this.state.settings.audio, ...patch };
    this.notify();
  }

  public updateVisual(patch: Partial<AppSettings['visual']>): void {
    this.state.settings.visual = { ...this.state.settings.visual, ...patch };
    this.notify();
  }

  /**
   * Smart Play adaptive scenario recommender:
   * Inspects recent runs to find weakest mechanical metric (overshoot, smoothness, path deviation, TTK)
   * and picks a matching scenario respecting user Likes/Dislikes.
   */
  public getSmartPlayRecommendation(excludeId?: string): {
    scenario: ScenarioConfig;
    reason: string;
  } {
    const all = this.getAllScenarios().filter(
      (s) => !this.state.dislikedScenarioIds.includes(s.id) && s.id !== excludeId
    );
    const pool = all.length > 0 ? all : BUILTIN_SCENARIOS;

    const recent = this.state.runs.slice(0, 6);
    if (recent.length === 0) {
      return {
        scenario: pool[0],
        reason: 'Recommended starter benchmark to establish your baseline telemetry.',
      };
    }

    const avgOvershoot = recent.reduce((a, r) => a + r.overshootPct, 0) / recent.length;
    const avgSmooth = recent.reduce((a, r) => a + r.smoothnessPct, 0) / recent.length;
    const avgDev = recent.reduce((a, r) => a + r.pathDeviationDeg, 0) / recent.length;

    let targetCategory: ScenarioConfig['category'] = 'flicking';
    let reason = 'Balances precision flicking and rapid target acquisition.';

    if (avgSmooth < 80) {
      targetCategory = 'tracking';
      reason = `Your recent tracking smoothness averaged ${avgSmooth.toFixed(0)}%. Smooth tracking drills will stabilize micro-jitter.`;
    } else if (avgDev > 1.35) {
      targetCategory = 'special';
      reason = `Path deviation averaged ${avgDev.toFixed(2)}°. Shortest-path and tempo drills will straighten your flick vectors.`;
    } else if (avgOvershoot > 17) {
      targetCategory = 'flicking';
      reason = `Overshoot reached ${avgOvershoot.toFixed(1)}% recently. Micro-flick stopping drills sharpen deceleration control.`;
    } else {
      targetCategory = 'switching';
      reason = 'Strong accuracy and smoothness detected — pushing kinetic target switching to elevate KPM.';
    }

    const candidates = pool.filter((s) => s.category === targetCategory);
    const preferred = candidates.filter((s) => this.state.likedScenarioIds.includes(s.id));
    const list = preferred.length > 0 ? preferred : candidates.length > 0 ? candidates : pool;
    const pick = list[Math.floor(Math.random() * list.length)];
    return { scenario: pick, reason };
  }

  public clearDemoData(): void {
    this.state.runs = this.state.runs.filter((r) => !r.isDemo);
    for (const p of this.state.profiles) {
      p.rounds = p.rounds.filter((rd) => !rd.id.startsWith('sf-round-'));
    }
    this.state.hasDemoData = false;
    this.notify();
  }

  public resetAll(): void {
    localStorage.removeItem(STORAGE_KEY);
    this.state = createInitialState();
    this.notify();
  }

  public exportJson(): string {
    return JSON.stringify(this.state, null, 2);
  }

  public importJson(raw: string): boolean {
    try {
      const parsed = JSON.parse(raw) as AppState;
      if (!parsed || !Array.isArray(parsed.profiles) || !parsed.settings) return false;
      this.state = parsed;
      this.notify();
      return true;
    } catch {
      return false;
    }
  }
}

export const store = new CarbonStore();
