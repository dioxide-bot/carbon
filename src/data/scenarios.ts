import {
  DailyRoutine,
  ReplayFrame,
  RunTelemetry,
  ScenarioConfig,
  SensFinderProfile,
  SensFinderRound,
  TargetSnapshot,
} from '../types';
import { analyzeRunTelemetry } from '../engine/TelemetryAnalyzer';

export const BUILTIN_SCENARIOS: ScenarioConfig[] = [
  {
    id: 'boxed-microflicks',
    name: 'Boxed Microflicks',
    category: 'flicking',
    description:
      'Compact headshot-sized spheres inside a tight tactical box. Tests micro-corrections, stopping power, and overshoot control.',
    durationSec: 45,
    mode: 'click',
    targetShape: 'sphere',
    targetRadius: 0.42,
    targetCount: 4,
    targetHp: 1,
    moveSpeed: 0,
    strafePattern: 'static',
    gravity: 0,
    bounciness: 0.8,
    spawnWidth: 9.5,
    spawnHeight: 5.5,
    spawnDepth: 16,
    magazineSize: 0,
    reloadOnKill: false,
    difficulty: 'Intermediate',
    recommendedGames: ['valorant', 'cs2', 'r6'],
  },
  {
    id: 'sixshot-precision',
    name: 'Sixshot Precision',
    category: 'flicking',
    description:
      'Six tiny static targets across a wide horizon. Classic path-efficiency and click-timing benchmark for tactical shooters.',
    durationSec: 45,
    mode: 'click',
    targetShape: 'sphere',
    targetRadius: 0.34,
    targetCount: 6,
    targetHp: 1,
    moveSpeed: 0,
    strafePattern: 'static',
    gravity: 0,
    bounciness: 0.8,
    spawnWidth: 18,
    spawnHeight: 9,
    spawnDepth: 18,
    magazineSize: 0,
    reloadOnKill: false,
    difficulty: 'Advanced',
    recommendedGames: ['valorant', 'cs2', 'pubg', 'r6'],
  },
  {
    id: 'gridshot-reflex',
    name: 'Gridshot Reflex',
    category: 'flicking',
    description:
      'High-tempo 3-target speed flicking drill for warmup and raw click cadence. (Not recommended for Sensitivity Finder precision).',
    durationSec: 45,
    mode: 'click',
    targetShape: 'sphere',
    targetRadius: 0.82,
    targetCount: 3,
    targetHp: 1,
    moveSpeed: 0,
    strafePattern: 'static',
    gravity: 0,
    bounciness: 0.8,
    spawnWidth: 11,
    spawnHeight: 6.5,
    spawnDepth: 15,
    magazineSize: 0,
    reloadOnKill: false,
    difficulty: 'Beginner',
    recommendedGames: ['valorant', 'fortnite', 'cod'],
  },
  {
    id: 'wide-pokeball',
    name: 'Wide Angle Pokeball',
    category: 'flicking',
    description:
      'Wide horizontal target transitions requiring full-arm sweeps followed by crisp wrist micro-stops.',
    durationSec: 45,
    mode: 'click',
    targetShape: 'sphere',
    targetRadius: 0.55,
    targetCount: 4,
    targetHp: 1,
    moveSpeed: 0,
    strafePattern: 'static',
    gravity: 0,
    bounciness: 0.8,
    spawnWidth: 23,
    spawnHeight: 7,
    spawnDepth: 17,
    magazineSize: 0,
    reloadOnKill: false,
    difficulty: 'Intermediate',
    recommendedGames: ['cs2', 'valorant', 'bf2042', 'pubg'],
  },
  {
    id: 'smoothness-sphere',
    name: 'Smoothness Sphere',
    category: 'tracking',
    description:
      'Continuous horizontal & arc gliding sphere designed to expose micro-jitter and measure raw aiming smoothness.',
    durationSec: 45,
    mode: 'track',
    targetShape: 'sphere',
    targetRadius: 0.72,
    targetCount: 1,
    targetHp: 9999,
    moveSpeed: 5.2,
    strafePattern: 'arc',
    gravity: 0,
    bounciness: 0.9,
    spawnWidth: 18,
    spawnHeight: 7,
    spawnDepth: 16,
    magazineSize: 0,
    reloadOnKill: false,
    difficulty: 'Intermediate',
    recommendedGames: ['apex', 'overwatch2', 'quake', 'pubg'],
  },
  {
    id: 'close-fast-strafes',
    name: 'Close Fast Strafes',
    category: 'tracking',
    description:
      'Aggressive close-quarters capsule bot with unpredictable ADAD direction reversals. Core Apex & Finals tracking test.',
    durationSec: 45,
    mode: 'track',
    targetShape: 'capsule',
    targetRadius: 0.68,
    targetCount: 1,
    targetHp: 9999,
    moveSpeed: 8.6,
    strafePattern: 'reactive',
    gravity: 0,
    bounciness: 1.0,
    spawnWidth: 15,
    spawnHeight: 5,
    spawnDepth: 12,
    magazineSize: 0,
    reloadOnKill: false,
    difficulty: 'Advanced',
    recommendedGames: ['apex', 'finals', 'cod', 'fortnite'],
  },
  {
    id: 'strafe-microtrack',
    name: 'Strafe Microtrack',
    category: 'tracking',
    description:
      'Headshot-level horizontal strafing target calibrated for tactical FPS counter-strafing duels.',
    durationSec: 45,
    mode: 'track',
    targetShape: 'headshot',
    targetRadius: 0.54,
    targetCount: 1,
    targetHp: 9999,
    moveSpeed: 4.5,
    strafePattern: 'linear',
    gravity: 0,
    bounciness: 1.0,
    spawnWidth: 13,
    spawnHeight: 3,
    spawnDepth: 16,
    magazineSize: 0,
    reloadOnKill: false,
    difficulty: 'Intermediate',
    recommendedGames: ['valorant', 'cs2', 'r6'],
  },
  {
    id: 'popcorn-bounce',
    name: 'Vertical Popcorn Bounce',
    category: 'tracking',
    description:
      'Gravity-driven elastic spheres rebounding across the arena floor. Trains verticality and curved arc tracking.',
    durationSec: 45,
    mode: 'click',
    targetShape: 'sphere',
    targetRadius: 0.65,
    targetCount: 3,
    targetHp: 1,
    moveSpeed: 5.5,
    strafePattern: 'popcorn',
    gravity: 13.5,
    bounciness: 0.94,
    spawnWidth: 16,
    spawnHeight: 9,
    spawnDepth: 16,
    magazineSize: 0,
    reloadOnKill: false,
    difficulty: 'Pro',
    recommendedGames: ['overwatch2', 'fortnite', 'finals', 'quake'],
  },
  {
    id: 'reactive-air',
    name: 'Reactive Air Strafe',
    category: 'tracking',
    description:
      'High-elevation erratic gliding target with rapid speed bursts for vertical tracking and flick recovery.',
    durationSec: 45,
    mode: 'track',
    targetShape: 'sphere',
    targetRadius: 0.62,
    targetCount: 1,
    targetHp: 9999,
    moveSpeed: 7.4,
    strafePattern: 'reactive',
    gravity: 0,
    bounciness: 0.95,
    spawnWidth: 19,
    spawnHeight: 9.5,
    spawnDepth: 15,
    magazineSize: 0,
    reloadOnKill: false,
    difficulty: 'Pro',
    recommendedGames: ['overwatch2', 'apex', 'quake'],
  },
  {
    id: 'switch-360',
    name: 'Switch 360 Kinetic',
    category: 'switching',
    description:
      'Multi-HP moving spheres demanding rapid target acquisition, brief tracking confirmation, and instant target-switching.',
    durationSec: 45,
    mode: 'switch',
    targetShape: 'sphere',
    targetRadius: 0.68,
    targetCount: 4,
    targetHp: 35,
    moveSpeed: 4.4,
    strafePattern: 'linear',
    gravity: 0,
    bounciness: 1.0,
    spawnWidth: 19,
    spawnHeight: 8,
    spawnDepth: 16,
    magazineSize: 0,
    reloadOnKill: true,
    difficulty: 'Intermediate',
    recommendedGames: ['apex', 'cod', 'finals', 'bf2042'],
  },
  {
    id: 'headshot-switch',
    name: 'Angle Hold Switch',
    category: 'switching',
    description:
      'Tactical horizontal head-level target switching with quick TTK bursts for multi-frag site holds.',
    durationSec: 45,
    mode: 'switch',
    targetShape: 'headshot',
    targetRadius: 0.5,
    targetCount: 4,
    targetHp: 22,
    moveSpeed: 2.8,
    strafePattern: 'linear',
    gravity: 0,
    bounciness: 1.0,
    spawnWidth: 16,
    spawnHeight: 3.5,
    spawnDepth: 16,
    magazineSize: 12,
    reloadOnKill: true,
    difficulty: 'Advanced',
    recommendedGames: ['valorant', 'cs2', 'r6', 'pubg'],
  },
  {
    id: 'cluster-switch',
    name: 'Cluster Micro-Switch',
    category: 'switching',
    description:
      'Tightly grouped moving targets testing fast micro-switches with zero wasted transition distance.',
    durationSec: 45,
    mode: 'switch',
    targetShape: 'sphere',
    targetRadius: 0.56,
    targetCount: 5,
    targetHp: 24,
    moveSpeed: 3.2,
    strafePattern: 'arc',
    gravity: 0,
    bounciness: 1.0,
    spawnWidth: 12,
    spawnHeight: 6,
    spawnDepth: 15,
    magazineSize: 0,
    reloadOnKill: false,
    difficulty: 'Advanced',
    recommendedGames: ['cod', 'finals', 'bf2042', 'apex'],
  },
  {
    id: 'metronome-click',
    name: 'Metronome Precision 110',
    category: 'special',
    description:
      'Tempo-locked click timing synchronized to a 110 BPM metronome. Eliminates panic-clicking and stabilizes path straightness.',
    durationSec: 45,
    mode: 'click',
    targetShape: 'sphere',
    targetRadius: 0.48,
    targetCount: 5,
    targetHp: 1,
    moveSpeed: 0,
    strafePattern: 'static',
    gravity: 0,
    bounciness: 0.8,
    spawnWidth: 15,
    spawnHeight: 7.5,
    spawnDepth: 16,
    magazineSize: 0,
    reloadOnKill: false,
    difficulty: 'Intermediate',
    recommendedGames: ['valorant', 'cs2', 'carbon'],
    metronomeTargetBpm: 110,
  },
  {
    id: 'pathing-chain',
    name: 'Optimal Pathing Chain',
    category: 'special',
    description:
      'High-density static field engineered for Shortest-Path visualization and sub-1.5° straight-line flick discipline.',
    durationSec: 45,
    mode: 'click',
    targetShape: 'sphere',
    targetRadius: 0.45,
    targetCount: 7,
    targetHp: 1,
    moveSpeed: 0,
    strafePattern: 'static',
    gravity: 0,
    bounciness: 0.8,
    spawnWidth: 17,
    spawnHeight: 8.5,
    spawnDepth: 16,
    magazineSize: 0,
    reloadOnKill: false,
    difficulty: 'Advanced',
    recommendedGames: ['valorant', 'cs2', 'carbon'],
  },
];

export const DAILY_ROUTINES: DailyRoutine[] = [
  {
    id: 'routine-tacfps',
    name: 'TacFPS Precision Warmup',
    subtitle: 'VALORANT · CS2 · Rainbow Six Siege',
    focus: 'Micro-corrections, stopping power & head-level switching',
    estimatedMin: 8,
    warmupTip: 'Wrist Mobility: 20s gentle figure-8 rotations + 10s eye horizon focus before round 1.',
    steps: [
      { scenarioId: 'boxed-microflicks', rounds: 2 },
      { scenarioId: 'sixshot-precision', rounds: 2 },
      { scenarioId: 'strafe-microtrack', rounds: 2 },
      { scenarioId: 'headshot-switch', rounds: 2 },
    ],
  },
  {
    id: 'routine-tracking',
    name: 'Tracking Smoothness Lab',
    subtitle: 'Apex Legends · Overwatch 2 · THE FINALS',
    focus: 'Smooth angular velocity, reactive direction reads & verticality',
    estimatedMin: 9,
    warmupTip: 'Shoulder Relaxation: Drop tension from forearm and keep grip pressure light during glides.',
    steps: [
      { scenarioId: 'smoothness-sphere', rounds: 2 },
      { scenarioId: 'close-fast-strafes', rounds: 2 },
      { scenarioId: 'reactive-air', rounds: 2 },
      { scenarioId: 'popcorn-bounce', rounds: 2 },
    ],
  },
  {
    id: 'routine-pathing',
    name: 'Pathing & Tempo Protocol',
    subtitle: 'All Competitive FPS',
    focus: 'Shortest-path routing, metronome cadence & overshoot elimination',
    estimatedMin: 7,
    warmupTip: 'Enable Static or Optimal Path Overlay in Trainer HUD to compare straight-line vectors live.',
    steps: [
      { scenarioId: 'metronome-click', rounds: 2 },
      { scenarioId: 'pathing-chain', rounds: 2 },
      { scenarioId: 'wide-pokeball', rounds: 2 },
    ],
  },
  {
    id: 'routine-benchmark',
    name: 'Complete CARBON Benchmark',
    subtitle: 'Full Mechanical Evaluation',
    focus: 'Balanced composite score across Flicking, Tracking, and Switching',
    estimatedMin: 10,
    warmupTip: 'Play all 4 core disciplines back-to-back to refresh your Smart Play weakness profile.',
    steps: [
      { scenarioId: 'sixshot-precision', rounds: 2 },
      { scenarioId: 'smoothness-sphere', rounds: 2 },
      { scenarioId: 'switch-360', rounds: 2 },
      { scenarioId: 'boxed-microflicks', rounds: 2 },
    ],
  },
];

/**
 * Generates realistic synthetic 3D replay frames & telemetry for initial demo runs
 * so Analysis & 3D Replay Space are immediately rich and inspectable on launch.
 */
function buildSyntheticReplayRun(params: {
  id: string;
  scenario: ScenarioConfig;
  cm360: number;
  dpi: number;
  hoursAgo: number;
  skillFactor: number; // 0.65 - 1.0
  seed: number;
  profileId?: string;
}): RunTelemetry {
  const { id, scenario, cm360, dpi, hoursAgo, skillFactor, seed, profileId } = params;
  const rng = (n: number) => {
    const x = Math.sin(seed * 9301 + n * 49297 + 233) * 10000;
    return x - Math.floor(x);
  };

  const duration = 12; // concise 12s demo replays for crisp instant playback
  const fps = 30;
  const totalFrames = duration * fps;
  const frames: ReplayFrame[] = [];

  // Initialize deterministic targets
  let nextTid = 1;
  const spawnTarget = (idx: number): TargetSnapshot => {
    const x = (rng(idx * 13 + 1) - 0.5) * scenario.spawnWidth * 0.72;
    const y = (rng(idx * 17 + 2) - 0.5) * scenario.spawnHeight * 0.68;
    const z = scenario.spawnDepth;
    return {
      id: nextTid++,
      x,
      y,
      z,
      vx: scenario.moveSpeed > 0 ? (rng(idx * 7) > 0.5 ? 1 : -1) * scenario.moveSpeed * 0.75 : 0,
      vy: scenario.strafePattern === 'popcorn' ? 5.5 : 0,
      vz: 0,
      radius: scenario.targetRadius,
      hp: scenario.targetHp,
      maxHp: scenario.targetHp,
      shape: scenario.targetShape,
      hitFlash: 0,
    };
  };

  const targets: TargetSnapshot[] = Array.from({ length: scenario.targetCount }, (_, i) => spawnTarget(i + 1));

  let yaw = 0;
  let pitch = 0;
  let score = 0;
  let hits = 0;
  let shots = 0;
  let kills = 0;
  let activeIdx = 0;
  let flickProgress = 0;
  let startYaw = 0;
  let startPitch = 0;
  let curveSign = 1;
  let overshootAmt = 0;

  const angleOf = (t: TargetSnapshot) => ({
    yaw: (Math.atan2(t.x, t.z) * 180) / Math.PI,
    pitch: (Math.atan2(t.y, Math.hypot(t.x, t.z)) * 180) / Math.PI,
  });

  for (let i = 0; i < totalFrames; i++) {
    const t = i / fps;
    const dt = 1 / fps;

    // Move dynamic targets
    for (const tg of targets) {
      if (scenario.moveSpeed > 0) {
        tg.x += tg.vx * dt;
        if (Math.abs(tg.x) > scenario.spawnWidth * 0.42) tg.vx *= -1;
        if (scenario.strafePattern === 'arc') {
          tg.y = Math.sin(t * 2.1 + tg.id) * (scenario.spawnHeight * 0.25);
        } else if (scenario.strafePattern === 'reactive' && i % 24 === 0 && rng(i) > 0.45) {
          tg.vx *= -1;
        }
      }
      if (tg.hitFlash > 0) tg.hitFlash = Math.max(0, tg.hitFlash - dt * 5);
    }

    const focus = targets[activeIdx % targets.length];
    const dest = angleOf(focus);

    let shooting = false;
    let hit = false;
    let kill = false;

    if (scenario.mode === 'track') {
      const lag = (1.12 - skillFactor) * 2.4;
      const jitter = Math.sin(t * 14 + seed) * (1.05 - skillFactor) * 1.4;
      yaw += (dest.yaw + jitter - yaw) * Math.min(1, dt * (9.5 - lag));
      pitch += (dest.pitch + Math.cos(t * 11) * (1.05 - skillFactor) * 0.9 - pitch) * Math.min(1, dt * 8.5);
      const err = Math.hypot(yaw - dest.yaw, pitch - dest.pitch);
      shooting = true;
      shots++;
      if (err < 2.9) {
        hit = true;
        hits++;
        score += 18;
        focus.hitFlash = 0.7;
      }
    } else {
      // Click or switch flick transition
      const flickSpeed = 0.065 + skillFactor * 0.045;
      flickProgress += flickSpeed;
      const ease = 1 - Math.pow(1 - Math.min(1, flickProgress), 3);
      const arcBend = Math.sin(Math.min(1, flickProgress) * Math.PI) * (1.2 - skillFactor) * 3.8 * curveSign;
      // Optional realistic overshoot hump near end of flick
      const overHump =
        overshootAmt > 0 && flickProgress > 0.65 && flickProgress < 0.98
          ? Math.sin(((flickProgress - 0.65) / 0.33) * Math.PI) * overshootAmt
          : 0;

      const dx = dest.yaw - startYaw;
      const dy = dest.pitch - startPitch;
      const dist = Math.max(0.01, Math.hypot(dx, dy));
      const nx = -dy / dist;
      const ny = dx / dist;

      yaw = startYaw + dx * ease + (dx / dist) * overHump + nx * arcBend;
      pitch = startPitch + dy * ease + (dy / dist) * overHump + ny * arcBend;

      if (flickProgress >= 1.02) {
        shooting = true;
        shots++;
        const missed = rng(i * 31 + seed) > 0.76 + skillFactor * 0.2;
        if (!missed) {
          hit = true;
          hits++;
          kill = true;
          kills++;
          score += scenario.mode === 'switch' ? 140 : 115;
          // Respawn killed target
          targets[activeIdx % targets.length] = spawnTarget(i + 20);
          activeIdx = (activeIdx + 1) % targets.length;
          startYaw = yaw;
          startPitch = pitch;
          flickProgress = 0;
          curveSign = rng(i * 5) > 0.5 ? 1 : -1;
          // Introduce realistic overshoot on ~20-35% of flicks depending on sens distance from 34.5cm
          const sensError = Math.abs(cm360 - 34.5) / 22;
          overshootAmt = rng(i * 19) < 0.16 + sensError * 0.35 ? 0.8 + sensError * 1.6 : 0;
        } else {
          // Small corrective retry after miss
          flickProgress = 0.78;
        }
      }
    }

    const prev = frames[frames.length - 1];
    const speedDegPerSec = prev ? Math.hypot(yaw - prev.yaw, pitch - prev.pitch) / dt : 0;
    const deviationDeg = Math.hypot(yaw - dest.yaw, pitch - dest.pitch);

    frames.push({
      t: Number(t.toFixed(3)),
      yaw: Number(yaw.toFixed(3)),
      pitch: Number(pitch.toFixed(3)),
      targets: targets.map((tg) => ({ ...tg })),
      shooting,
      hit,
      kill,
      optimalYaw: Number(dest.yaw.toFixed(3)),
      optimalPitch: Number(dest.pitch.toFixed(3)),
      deviationDeg: Number(deviationDeg.toFixed(2)),
      speedDegPerSec: Number(speedDegPerSec.toFixed(1)),
    });
  }

  // Scale score up to full 45s equivalent for realistic dashboard figures
  const scaleFactor = scenario.durationSec / duration;
  const run = analyzeRunTelemetry({
    id,
    timestamp: Date.now() - Math.round(hoursAgo * 3600 * 1000),
    scenario,
    frames,
    score: Math.round(score * scaleFactor),
    hits: Math.round(hits * scaleFactor),
    shots: Math.round(shots * scaleFactor),
    kills: Math.round(kills * scaleFactor),
    cm360,
    dpi,
    sensFinderProfileId: profileId,
  });
  run.isDemo = true;
  return run;
}

export function createSeedDemoData(): {
  profiles: SensFinderProfile[];
  runs: RunTelemetry[];
} {
  const profileId = 'profile-valorant-pro';
  const valScenarios = [
    BUILTIN_SCENARIOS.find((s) => s.id === 'boxed-microflicks')!,
    BUILTIN_SCENARIOS.find((s) => s.id === 'sixshot-precision')!,
    BUILTIN_SCENARIOS.find((s) => s.id === 'strafe-microtrack')!,
    BUILTIN_SCENARIOS.find((s) => s.id === 'headshot-switch')!,
  ];

  // Realistic bell-shaped performance peaking around ~35.2 cm/360 (0.371 Valorant @ 800 DPI)
  const testCmValues = [24.0, 48.5, 31.2, 41.0, 27.5, 36.8, 34.0, 52.0, 35.5, 29.4, 38.2, 34.8, 33.1, 35.8];
  const rounds: SensFinderRound[] = [];
  const runs: RunTelemetry[] = [];

  testCmValues.forEach((cm, idx) => {
    const scen = valScenarios[idx % valScenarios.length];
    const distFromOpt = (cm - 35.2) / 13.5;
    const bell = Math.exp(-0.5 * distFromOpt * distFromOpt); // peaks at 1.0 near 35.2
    const jitter = Math.sin(idx * 4.7) * 0.04;
    const perf = Math.max(0.55, Math.min(0.99, 0.68 + bell * 0.28 + jitter));

    const score = Math.round((scen.mode === 'track' ? 2800 : 2100) * (0.72 + perf * 0.36));
    const accuracy = Number((74 + perf * 21.5).toFixed(1));
    const pathDeviationDeg = Number(Math.max(0.55, 2.75 - perf * 1.95).toFixed(2));
    const overshootPct = Number(
      Math.max(5.5, (cm < 35.2 ? 32 - perf * 14 : 18 - perf * 9) + (35.2 - cm) * 0.45).toFixed(1)
    );
    const undershootPct = Number(
      Math.max(5.0, (cm > 35.2 ? 30 - perf * 13 : 16 - perf * 8) + (cm - 35.2) * 0.42).toFixed(1)
    );
    const smoothnessPct = Number(Math.min(96.5, 64 + perf * 30).toFixed(1));
    const avgTtkMs = Math.round(540 - perf * 175);
    const efficiencyPct = Number(Math.min(96.8, 72 + perf * 22).toFixed(1));

    const runId = `demo-run-${idx + 1}`;
    rounds.push({
      id: `sf-round-${idx + 1}`,
      runId,
      timestamp: Date.now() - (16 - idx) * 3600 * 1000 * 0.85,
      scenarioId: scen.id,
      scenarioName: scen.name,
      cm360: cm,
      score,
      accuracy,
      pathDeviationDeg,
      overshootPct,
      undershootPct,
      smoothnessPct,
      avgTtkMs,
      efficiencyPct,
    });

    // Attach full 3D playable replays for the 5 most recent runs
    if (idx >= testCmValues.length - 5) {
      runs.push(
        buildSyntheticReplayRun({
          id: runId,
          scenario: scen,
          cm360: cm,
          dpi: 800,
          hoursAgo: (testCmValues.length - idx) * 1.4,
          skillFactor: perf,
          seed: idx + 11,
          profileId,
        })
      );
    }
  });

  // Add one extra Smoothness Sphere tracking replay
  const smoothScen = BUILTIN_SCENARIOS.find((s) => s.id === 'smoothness-sphere')!;
  runs.push(
    buildSyntheticReplayRun({
      id: 'demo-run-smooth-1',
      scenario: smoothScen,
      cm360: 35.2,
      dpi: 800,
      hoursAgo: 0.4,
      skillFactor: 0.91,
      seed: 99,
    })
  );

  runs.sort((a, b) => b.timestamp - a.timestamp);

  const valorantProfile: SensFinderProfile = {
    id: profileId,
    name: 'VALORANT — Competitive Main',
    gameId: 'valorant',
    dpi: 800,
    minCm360: 22,
    maxCm360: 54,
    dataFalloff: 0.08,
    formulaPreset: 'tacfps',
    customFormula: 'score * 0.35 + accuracy * 0.30 - deviation * 0.20 - overshoot * 0.15',
    scenarioIds: valScenarios.map((s) => s.id),
    rounds,
    createdAt: Date.now() - 48 * 3600 * 1000,
  };

  const apexProfile: SensFinderProfile = {
    id: 'profile-apex-track',
    name: 'Apex Legends — Tracking & Switch',
    gameId: 'apex',
    dpi: 800,
    minCm360: 20,
    maxCm360: 44,
    dataFalloff: 0.1,
    formulaPreset: 'tracking',
    customFormula: 'score * 0.30 + smoothness * 0.35 + accuracy * 0.25 - deviation * 0.10',
    scenarioIds: ['smoothness-sphere', 'close-fast-strafes', 'switch-360', 'reactive-air'],
    rounds: [],
    createdAt: Date.now() - 12 * 3600 * 1000,
  };

  return {
    profiles: [valorantProfile, apexProfile],
    runs,
  };
}
