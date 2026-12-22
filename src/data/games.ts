import { FovType, GamePreset } from '../types';

export const GAME_PRESETS: GamePreset[] = [
  {
    id: 'valorant',
    name: 'VALORANT',
    shortName: 'VAL',
    yawDegPerCount: 0.07,
    defaultFov: 103,
    fovType: 'valorant',
    defaultAdsMultiplier: 1.0,
    defaultAdsFov: 89.56,
    recommendedRangeCm: [26, 62],
    sensDecimals: 3,
    playlistScenarioIds: ['boxed-microflicks', 'sixshot-precision', 'strafe-microtrack', 'headshot-switch'],
  },
  {
    id: 'cs2',
    name: 'Counter-Strike 2',
    shortName: 'CS2',
    yawDegPerCount: 0.022,
    defaultFov: 90,
    fovType: 'cs2',
    defaultAdsMultiplier: 1.0,
    defaultAdsFov: 40,
    recommendedRangeCm: [28, 65],
    sensDecimals: 3,
    playlistScenarioIds: ['boxed-microflicks', 'sixshot-precision', 'wide-pokeball', 'headshot-switch'],
  },
  {
    id: 'apex',
    name: 'Apex Legends',
    shortName: 'APEX',
    yawDegPerCount: 0.022,
    defaultFov: 110,
    fovType: 'apex',
    defaultAdsMultiplier: 1.0,
    defaultAdsFov: 90,
    recommendedRangeCm: [20, 48],
    sensDecimals: 2,
    playlistScenarioIds: ['smoothness-sphere', 'close-fast-strafes', 'switch-360', 'reactive-air'],
  },
  {
    id: 'overwatch2',
    name: 'Overwatch 2',
    shortName: 'OW2',
    yawDegPerCount: 0.0066,
    defaultFov: 103,
    fovType: 'overwatch',
    defaultAdsMultiplier: 0.3789,
    defaultAdsFov: 51,
    recommendedRangeCm: [18, 46],
    sensDecimals: 2,
    playlistScenarioIds: ['smoothness-sphere', 'reactive-air', 'popcorn-bounce', 'switch-360'],
  },
  {
    id: 'finals',
    name: 'THE FINALS',
    shortName: 'FINALS',
    yawDegPerCount: 0.001,
    defaultFov: 100,
    fovType: 'vertical',
    defaultAdsMultiplier: 0.85,
    defaultAdsFov: 70,
    recommendedRangeCm: [20, 45],
    sensDecimals: 1,
    playlistScenarioIds: ['close-fast-strafes', 'switch-360', 'popcorn-bounce', 'cluster-switch'],
  },
  {
    id: 'fortnite',
    name: 'Fortnite',
    shortName: 'FN',
    yawDegPerCount: 0.005555,
    defaultFov: 80,
    fovType: 'overwatch',
    defaultAdsMultiplier: 0.65,
    defaultAdsFov: 55,
    recommendedRangeCm: [18, 44],
    sensDecimals: 2,
    playlistScenarioIds: ['popcorn-bounce', 'close-fast-strafes', 'gridshot-reflex', 'switch-360'],
  },
  {
    id: 'cod',
    name: 'Call of Duty / Warzone',
    shortName: 'COD',
    yawDegPerCount: 0.0066,
    defaultFov: 120,
    fovType: 'overwatch',
    defaultAdsMultiplier: 1.0,
    defaultAdsFov: 80,
    recommendedRangeCm: [20, 46],
    sensDecimals: 2,
    playlistScenarioIds: ['switch-360', 'cluster-switch', 'close-fast-strafes', 'gridshot-reflex'],
  },
  {
    id: 'r6',
    name: 'Rainbow Six Siege',
    shortName: 'R6',
    yawDegPerCount: 0.005729578,
    defaultFov: 90,
    fovType: 'vertical',
    defaultAdsMultiplier: 0.5,
    defaultAdsFov: 55,
    recommendedRangeCm: [25, 58],
    sensDecimals: 1,
    playlistScenarioIds: ['boxed-microflicks', 'sixshot-precision', 'headshot-switch', 'wide-pokeball'],
  },
  {
    id: 'quake',
    name: 'Quake / Source Engine',
    shortName: 'QUAKE',
    yawDegPerCount: 0.022,
    defaultFov: 105,
    fovType: 'cs2',
    defaultAdsMultiplier: 1.0,
    defaultAdsFov: 60,
    recommendedRangeCm: [18, 42],
    sensDecimals: 2,
    playlistScenarioIds: ['reactive-air', 'smoothness-sphere', 'popcorn-bounce', 'switch-360'],
  },
  {
    id: 'bf2042',
    name: 'Battlefield 2042',
    shortName: 'BF2042',
    yawDegPerCount: 0.003333,
    defaultFov: 90,
    fovType: 'vertical',
    defaultAdsMultiplier: 0.85,
    defaultAdsFov: 60,
    recommendedRangeCm: [22, 48],
    sensDecimals: 1,
    playlistScenarioIds: ['switch-360', 'smoothness-sphere', 'cluster-switch', 'wide-pokeball'],
  },
  {
    id: 'pubg',
    name: 'PUBG: Battlegrounds',
    shortName: 'PUBG',
    yawDegPerCount: 0.002222,
    defaultFov: 103,
    fovType: 'overwatch',
    defaultAdsMultiplier: 0.85,
    defaultAdsFov: 70,
    recommendedRangeCm: [25, 55],
    sensDecimals: 1,
    playlistScenarioIds: ['sixshot-precision', 'smoothness-sphere', 'headshot-switch', 'wide-pokeball'],
  },
  {
    id: 'carbon',
    name: 'CARBON Native (cm/360)',
    shortName: 'CARBON',
    yawDegPerCount: 0.022,
    defaultFov: 103,
    fovType: 'valorant',
    defaultAdsMultiplier: 1.0,
    defaultAdsFov: 80,
    recommendedRangeCm: [20, 60],
    sensDecimals: 2,
    playlistScenarioIds: ['sixshot-precision', 'smoothness-sphere', 'switch-360', 'boxed-microflicks'],
  },
];

export function getGameById(id: string): GamePreset {
  return GAME_PRESETS.find((g) => g.id === id) || GAME_PRESETS[0];
}

/**
 * Convert cm/360 to a game's in-game sensitivity value at a given DPI.
 * Formula: cm/360 = (360 / (sens * yaw * dpi)) * 2.54
 * => sens = (360 * 2.54) / (cm360 * yaw * dpi)
 */
export function cm360ToGameSens(cm360: number, gameId: string, dpi: number): number {
  const game = getGameById(gameId);
  if (game.id === 'carbon') return Number(cm360.toFixed(2));
  const safeCm = Math.max(2, cm360);
  const safeDpi = Math.max(100, dpi);
  const sens = (360 * 2.54) / (safeCm * game.yawDegPerCount * safeDpi);
  return Number(sens.toFixed(game.sensDecimals));
}

/**
 * Convert a game's in-game sensitivity at given DPI into universal cm/360.
 */
export function gameSensToCm360(sens: number, gameId: string, dpi: number): number {
  const game = getGameById(gameId);
  if (game.id === 'carbon') return Number(Math.max(2, sens).toFixed(2));
  const safeSens = Math.max(0.0001, sens);
  const safeDpi = Math.max(100, dpi);
  const cm = (360 * 2.54) / (safeSens * game.yawDegPerCount * safeDpi);
  return Number(cm.toFixed(2));
}

export function cm360ToInches(cm360: number): number {
  return Number((cm360 / 2.54).toFixed(2));
}

export function degPerCountFromCm360(cm360: number, dpi: number): number {
  const inches360 = Math.max(1, cm360) / 2.54;
  return 360 / (inches360 * Math.max(100, dpi));
}

/**
 * Compute vertical FOV in radians from a game's FOV number and FOV type.
 */
export function computeVerticalFovDeg(fov: number, fovType: FovType, aspect = 16 / 9): number {
  const rad = (Math.max(40, Math.min(150, fov)) * Math.PI) / 180;
  if (fovType === 'vertical') {
    return fov;
  }
  if (fovType === 'cs2' || fovType === 'apex') {
    // 4:3 Hor+ scaling
    const vRad = 2 * Math.atan(Math.tan(rad / 2) / (4 / 3));
    return (vRad * 180) / Math.PI;
  }
  // Valorant / Overwatch use 16:9 horizontal FOV
  const refAspect = fovType === 'valorant' || fovType === 'overwatch' ? 16 / 9 : aspect;
  const vRad = 2 * Math.atan(Math.tan(rad / 2) / refAspect);
  return (vRad * 180) / Math.PI;
}

/**
 * Monitor Distance Horizontal (MDH) ADS multiplier matching hipfire feel across FOV zoom.
 * coeff = 0 => Focal Length (tan(ads/2)/tan(hip/2))
 * coeff = 0.75 or 1.0 => MDH 75% / 100%
 */
export function computeMdhAdsMultiplier(hipFovDeg: number, adsFovDeg: number, coeff = 0): number {
  const hipRad = (hipFovDeg * Math.PI) / 180;
  const adsRad = (adsFovDeg * Math.PI) / 180;
  if (coeff <= 0.001) {
    return Number((Math.tan(adsRad / 2) / Math.tan(hipRad / 2)).toFixed(4));
  }
  const num = Math.atan(coeff * Math.tan(adsRad / 2));
  const den = Math.atan(coeff * Math.tan(hipRad / 2));
  return Number((num / den).toFixed(4));
}
