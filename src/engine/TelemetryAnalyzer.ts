import { ReplayFrame, ReplayMarker, RunTelemetry, ScenarioConfig } from '../types';

export interface AcquisitionSegment {
  startIdx: number;
  endIdx: number;
  startYaw: number;
  startPitch: number;
  targetYaw: number;
  targetPitch: number;
  idealDistDeg: number;
  actualDistDeg: number;
  maxDeviationDeg: number;
  meanDeviationDeg: number;
  overshot: boolean;
  undershot: boolean;
  ttkMs: number;
}

/**
 * Reverse-engineered Oblivity telemetry analyzer:
 * Evaluates path deviation, overshoot, undershoot, jerk smoothness,
 * mouse velocity, efficiency ratio, and timeline mistake markers.
 */
export function analyzeRunTelemetry(params: {
  id: string;
  timestamp: number;
  scenario: ScenarioConfig;
  frames: ReplayFrame[];
  score: number;
  hits: number;
  shots: number;
  kills: number;
  cm360: number;
  dpi: number;
  sensFinderProfileId?: string;
}): RunTelemetry {
  const { id, timestamp, scenario, frames, score, hits, shots, kills, cm360, dpi, sensFinderProfileId } = params;
  const durationSec = frames.length > 1 ? Math.max(0.5, frames[frames.length - 1].t - frames[0].t) : scenario.durationSec;

  const accuracy = shots > 0 ? Math.min(100, (hits / shots) * 100) : 0;
  const kpm = (kills / durationSec) * 60;

  // Segment analysis between kills (or fixed windows for pure tracking)
  const segments: AcquisitionSegment[] = [];
  const markers: ReplayMarker[] = [];

  let segStart = 0;
  let totalSpeed = 0;
  let speedSamples = 0;

  // Compute angular velocity, acceleration, and jerk for smoothness
  const velocities: number[] = [];
  for (let i = 1; i < frames.length; i++) {
    const dt = Math.max(0.004, frames[i].t - frames[i - 1].t);
    const dy = frames[i].yaw - frames[i - 1].yaw;
    const dp = frames[i].pitch - frames[i - 1].pitch;
    const dist = Math.hypot(dy, dp);
    const vel = dist / dt;
    velocities.push(vel);
    totalSpeed += vel;
    speedSamples++;
  }

  let jerkSqSum = 0;
  let jerkCount = 0;
  for (let i = 2; i < velocities.length; i++) {
    const dt1 = Math.max(0.004, frames[i].t - frames[i - 1].t);
    const dt2 = Math.max(0.004, frames[i + 1].t - frames[i].t);
    const a1 = (velocities[i - 1] - velocities[i - 2]) / dt1;
    const a2 = (velocities[i] - velocities[i - 1]) / dt2;
    const jerk = (a2 - a1) / ((dt1 + dt2) * 0.5);
    jerkSqSum += jerk * jerk;
    jerkCount++;
  }
  const rmsJerk = jerkCount > 0 ? Math.sqrt(jerkSqSum / jerkCount) : 0;
  // Normalize RMS jerk onto an intuitive 0-100 smoothness scale
  const smoothnessPct = Number(Math.max(18, Math.min(99.2, 100 - Math.log10(1 + rmsJerk / 180) * 26)).toFixed(1));

  // Extract kill/miss markers & flick segments
  let missCount = 0;
  for (let i = 1; i < frames.length; i++) {
    const f = frames[i];
    if (f.shooting && !f.hit && !f.kill) {
      missCount++;
      if (missCount % 2 === 1 || scenario.mode === 'click') {
        markers.push({
          t: Number(f.t.toFixed(2)),
          type: 'miss',
          label: 'Missed Shot',
          value: `${f.deviationDeg.toFixed(1)}° off`,
        });
      }
    }

    if (f.kill) {
      markers.push({
        t: Number(f.t.toFixed(2)),
        type: 'kill',
        label: 'Target Eliminated',
      });

      const startFrame = frames[segStart];
      const dx = f.yaw - startFrame.yaw;
      const dy = f.pitch - startFrame.pitch;
      const idealDist = Math.hypot(dx, dy);

      if (i - segStart >= 3 && idealDist > 0.7) {
        let actualDist = 0;
        let devSum = 0;
        let maxDev = 0;
        let maxProj = 0;
        let overshot = false;
        let undershot = false;

        const ux = dx / idealDist;
        const uy = dy / idealDist;
        const projs: number[] = [];

        for (let k = segStart + 1; k <= i; k++) {
          const prev = frames[k - 1];
          const cur = frames[k];
          actualDist += Math.hypot(cur.yaw - prev.yaw, cur.pitch - prev.pitch);
          const rx = cur.yaw - startFrame.yaw;
          const ry = cur.pitch - startFrame.pitch;
          const proj = rx * ux + ry * uy;
          const perp = Math.abs(rx * -uy + ry * ux);
          projs.push(proj);
          if (proj > maxProj) maxProj = proj;
          devSum += perp;
          if (perp > maxDev) maxDev = perp;
        }

        // Overshoot: cursor traveled significantly beyond target center (> 108% of ideal distance and > 0.45 deg past)
        if (maxProj > idealDist * 1.07 && maxProj - idealDist > 0.42) {
          overshot = true;
          markers.push({
            t: Number(frames[Math.max(segStart, i - 2)].t.toFixed(2)),
            type: 'overshoot',
            label: 'Overshoot',
            value: `+${(maxProj - idealDist).toFixed(2)}°`,
          });
        } else {
          // Undershoot: initial ballistic push stalled between 45%-88% of distance before secondary micro-correction
          let stalledShort = false;
          for (let p = 2; p < projs.length - 3; p++) {
            const frac = projs[p] / idealDist;
            const stepVel = Math.abs(projs[p] - projs[p - 1]);
            const prevVel = Math.abs(projs[p - 1] - projs[p - 2]);
            if (frac > 0.45 && frac < 0.87 && prevVel > 0.25 && stepVel < prevVel * 0.28) {
              stalledShort = true;
              break;
            }
          }
          if (stalledShort) {
            undershot = true;
            markers.push({
              t: Number(frames[Math.floor((segStart + i) / 2)].t.toFixed(2)),
              type: 'undershoot',
              label: 'Undershoot',
              value: `Micro-adjust`,
            });
          }
        }

        const meanDev = devSum / Math.max(1, i - segStart);
        if (maxDev > 2.2) {
          markers.push({
            t: Number(frames[Math.floor((segStart + i) / 2)].t.toFixed(2)),
            type: 'deviation',
            label: 'Path Deviation',
            value: `${maxDev.toFixed(1)}°`,
          });
        }

        segments.push({
          startIdx: segStart,
          endIdx: i,
          startYaw: startFrame.yaw,
          startPitch: startFrame.pitch,
          targetYaw: f.yaw,
          targetPitch: f.pitch,
          idealDistDeg: idealDist,
          actualDistDeg: Math.max(idealDist, actualDist),
          maxDeviationDeg: maxDev,
          meanDeviationDeg: meanDev,
          overshot,
          undershot,
          ttkMs: (f.t - startFrame.t) * 1000,
        });
      }
      segStart = i;
    }
  }

  // Fallback deviation from per-frame deviationDeg (essential for tracking scenarios)
  const frameDevAvg =
    frames.length > 0
      ? frames.reduce((acc, f) => acc + f.deviationDeg, 0) / frames.length
      : 1.5;

  const pathDeviationDeg =
    segments.length > 0
      ? Number((segments.reduce((s, x) => s + x.meanDeviationDeg, 0) / segments.length).toFixed(2))
      : Number(frameDevAvg.toFixed(2));

  const overshootPct =
    segments.length > 0
      ? Number(((segments.filter((s) => s.overshot).length / segments.length) * 100).toFixed(1))
      : Number(Math.min(48, Math.max(4, frameDevAvg * 6.5)).toFixed(1));

  const undershootPct =
    segments.length > 0
      ? Number(((segments.filter((s) => s.undershot).length / segments.length) * 100).toFixed(1))
      : Number(Math.min(42, Math.max(5, frameDevAvg * 5.2)).toFixed(1));

  const avgTtkMs =
    segments.length > 0
      ? Math.round(segments.reduce((s, x) => s + x.ttkMs, 0) / segments.length)
      : kills > 0
        ? Math.round((durationSec * 1000) / kills)
        : 650;

  const reactionMs = Math.max(145, Math.min(420, Math.round(avgTtkMs * 0.42)));

  const efficiencyPct =
    segments.length > 0
      ? Number(
          Math.min(
            99,
            (segments.reduce((s, x) => s + x.idealDistDeg / Math.max(0.01, x.actualDistDeg), 0) /
              segments.length) *
              100
          ).toFixed(1)
        )
      : Number(Math.max(45, Math.min(97, 94 - pathDeviationDeg * 6)).toFixed(1));

  const avgSpeedDegPerSec = speedSamples > 0 ? Number((totalSpeed / speedSamples).toFixed(1)) : 0;

  // Keep markers sorted and capped cleanly for UI performance
  markers.sort((a, b) => a.t - b.t);

  return {
    id,
    timestamp,
    scenarioId: scenario.id,
    scenarioName: scenario.name,
    category: scenario.category,
    score: Math.round(score),
    accuracy: Number(accuracy.toFixed(1)),
    hits,
    shots,
    kills,
    kpm: Number(kpm.toFixed(1)),
    avgTtkMs,
    reactionMs,
    pathDeviationDeg,
    overshootPct,
    undershootPct,
    smoothnessPct,
    avgSpeedDegPerSec,
    efficiencyPct,
    cm360: Number(cm360.toFixed(2)),
    dpi,
    sensFinderProfileId,
    frames,
    markers: markers.slice(0, 120),
  };
}
