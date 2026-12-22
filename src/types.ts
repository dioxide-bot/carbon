export type NavTab =
  | 'dashboard'
  | 'sens-finder'
  | 'trainer'
  | 'analysis'
  | 'converter'
  | 'options';

export type ScenarioCategory = 'flicking' | 'tracking' | 'switching' | 'special';
export type ScenarioMode = 'click' | 'track' | 'switch';
export type TargetShape = 'sphere' | 'capsule' | 'headshot';
export type StrafePattern = 'static' | 'linear' | 'reactive' | 'popcorn' | 'arc';
export type FovType = 'valorant' | 'overwatch' | 'cs2' | 'apex' | 'vertical';
export type StretchedAspect = '16:9' | '16:10' | '4:3' | '5:4' | '1:1';
export type PathAssistMode = 'off' | 'optimal' | 'simple' | 'static' | 'predict';
export type HitSoundType = 'crisp' | 'carbon' | 'valorant' | 'bubble' | 'thud';

export interface GamePreset {
  id: string;
  name: string;
  shortName: string;
  yawDegPerCount: number;
  defaultFov: number;
  fovType: FovType;
  defaultAdsMultiplier: number;
  defaultAdsFov: number;
  recommendedRangeCm: [number, number];
  sensDecimals: number;
  playlistScenarioIds: string[];
}

export interface ScenarioConfig {
  id: string;
  name: string;
  category: ScenarioCategory;
  description: string;
  durationSec: number;
  mode: ScenarioMode;
  targetShape: TargetShape;
  targetRadius: number; // world units
  targetCount: number;
  targetHp: number; // 1 for 1-click, higher for tracking/switching
  moveSpeed: number; // world units/sec
  strafePattern: StrafePattern;
  gravity: number;
  bounciness: number;
  spawnWidth: number;
  spawnHeight: number;
  spawnDepth: number;
  magazineSize: number; // 0 = unlimited
  reloadOnKill: boolean;
  difficulty: 'Beginner' | 'Intermediate' | 'Advanced' | 'Pro';
  recommendedGames: string[];
  metronomeTargetBpm?: number;
  isCustom?: boolean;
}

export interface DailyRoutine {
  id: string;
  name: string;
  subtitle: string;
  focus: string;
  estimatedMin: number;
  warmupTip: string;
  steps: { scenarioId: string; rounds: number }[];
}

export interface TargetSnapshot {
  id: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  radius: number;
  hp: number;
  maxHp: number;
  shape: TargetShape;
  hitFlash: number;
}

export interface ReplayFrame {
  t: number; // seconds from start
  yaw: number; // degrees
  pitch: number; // degrees
  targets: TargetSnapshot[];
  shooting: boolean;
  hit: boolean;
  kill: boolean;
  optimalYaw: number | null;
  optimalPitch: number | null;
  deviationDeg: number;
  speedDegPerSec: number;
}

export interface ReplayMarker {
  t: number;
  type: 'kill' | 'miss' | 'overshoot' | 'undershoot' | 'deviation';
  label: string;
  value?: string;
}

export interface RunTelemetry {
  id: string;
  timestamp: number;
  scenarioId: string;
  scenarioName: string;
  category: ScenarioCategory;
  score: number;
  accuracy: number; // 0-100
  hits: number;
  shots: number;
  kills: number;
  kpm: number;
  avgTtkMs: number;
  reactionMs: number;
  pathDeviationDeg: number;
  overshootPct: number;
  undershootPct: number;
  smoothnessPct: number;
  avgSpeedDegPerSec: number;
  efficiencyPct: number;
  cm360: number;
  dpi: number;
  sensFinderProfileId?: string;
  frames: ReplayFrame[];
  markers: ReplayMarker[];
  isDemo?: boolean;
}

export interface SensFinderRound {
  id: string;
  runId: string;
  timestamp: number;
  scenarioId: string;
  scenarioName: string;
  cm360: number;
  score: number;
  accuracy: number;
  pathDeviationDeg: number;
  overshootPct: number;
  undershootPct: number;
  smoothnessPct: number;
  avgTtkMs: number;
  efficiencyPct: number;
}

export type FormulaPreset = 'balanced' | 'tacfps' | 'tracking' | 'speed' | 'custom';

export interface SensFinderProfile {
  id: string;
  name: string;
  gameId: string;
  dpi: number;
  minCm360: number;
  maxCm360: number;
  dataFalloff: number; // 0.0 to 0.5
  formulaPreset: FormulaPreset;
  customFormula: string;
  scenarioIds: string[];
  rounds: SensFinderRound[];
  createdAt: number;
}

export interface CrosshairConfig {
  color: string;
  opacity: number;
  length: number;
  thickness: number; // odd values (1,3,5) use top-left center pixel offset
  offset: number;
  centerDot: boolean;
  dotSize: number;
  outline: boolean;
  outlineOpacity: number;
  tShape: boolean;
}

export interface AudioConfig {
  masterVolume: number; // 0-1
  hitSound: HitSoundType;
  killChime: boolean;
  pitchRamp: boolean;
  metronomeEnabled: boolean;
  metronomeBpm: number;
  uiSfx: boolean;
}

export interface VisualConfig {
  fov: number; // decimal precision supported
  fovType: FovType;
  stretchedAspect: StretchedAspect;
  arenaBg: string;
  wallColor: string;
  gridColor: string;
  targetColor: string;
  targetHitColor: string;
  pathAssistMode: PathAssistMode;
  showPlayerTrail: boolean;
  showHudStats: boolean;
  sensRandomizerEnabled: boolean;
  sensRandomizerPct: number;
}

export interface AppSettings {
  activeGameId: string;
  dpi: number;
  cm360: number;
  adsMultiplier: number;
  crosshair: CrosshairConfig;
  audio: AudioConfig;
  visual: VisualConfig;
}

export interface AppState {
  activeTab: NavTab;
  profiles: SensFinderProfile[];
  activeProfileId: string;
  runs: RunTelemetry[];
  customScenarios: ScenarioConfig[];
  likedScenarioIds: string[];
  dislikedScenarioIds: string[];
  dailyStreak: number;
  totalPlaySec: number;
  settings: AppSettings;
  hasDemoData: boolean;
}
