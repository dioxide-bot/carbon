import {
  AppSettings,
  CrosshairConfig,
  ReplayFrame,
  RunTelemetry,
  ScenarioConfig,
  StretchedAspect,
  TargetSnapshot,
} from '../types';
import { computeVerticalFovDeg, degPerCountFromCm360 } from '../data/games';
import { audioEngine } from './AudioEngine';
import { analyzeRunTelemetry } from './TelemetryAnalyzer';

interface Particle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  color: string;
}

interface FloatingText {
  x: number;
  y: number;
  z: number;
  text: string;
  life: number;
  color: string;
}

export interface LiveHudState {
  running: boolean;
  locked: boolean;
  controlMode: 'pointer-lock' | 'direct';
  timeLeft: number;
  score: number;
  accuracy: number;
  kills: number;
  ammo: number;
  maxAmmo: number;
  effectiveCm360: number;
  metronomeBeat: boolean;
}

export class ArenaEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private rafId: number | null = null;
  private lastTime = 0;

  // Game state
  private scenario: ScenarioConfig | null = null;
  private settings: AppSettings;
  private baseCm360 = 35;
  private sensFinderProfileId?: string;
  private running = false;
  private paused = false;
  private elapsed = 0;
  private yaw = 0;
  private pitch = 0;
  private targets: TargetSnapshot[] = [];
  private nextTargetId = 1;
  private particles: Particle[] = [];
  private floats: FloatingText[] = [];
  private frames: ReplayFrame[] = [];
  private trail: { yaw: number; pitch: number; t: number; speed: number }[] = [];
  private staticAnchor: { yaw: number; pitch: number } | null = null;

  private score = 0;
  private hits = 0;
  private shots = 0;
  private kills = 0;
  private ammo = 0;
  private reloadTimer = 0;
  private mouseDown = false;
  private pendingClick = false;
  private hitmarkerAlpha = 0;
  private hitmarkerKill = false;
  private locked = false;
  private controlMode: 'pointer-lock' | 'direct' = 'pointer-lock';
  private lastDirectPos: { x: number; y: number } | null = null;

  private metronomeAccum = 0;
  private metronomeStep = 0;
  private metronomePulse = 0;
  private frameSampleAccum = 0;
  private trackTickAccum = 0;

  // Replay mode state
  private replayRun: RunTelemetry | null = null;
  private replayPlaying = false;
  private replayTime = 0;
  private replaySpeed = 1;
  private replayShowOptimal = true;
  private replayShowTrail = true;

  private onHudUpdate?: (hud: LiveHudState) => void;
  private onRunComplete?: (run: RunTelemetry) => void;
  private onReplayTick?: (time: number, playing: boolean) => void;

  constructor(
    canvas: HTMLCanvasElement,
    settings: AppSettings,
    callbacks?: {
      onHudUpdate?: (hud: LiveHudState) => void;
      onRunComplete?: (run: RunTelemetry) => void;
      onReplayTick?: (time: number, playing: boolean) => void;
    }
  ) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('2D canvas context unavailable');
    this.ctx = ctx;
    this.settings = settings;
    this.baseCm360 = settings.cm360;
    this.onHudUpdate = callbacks?.onHudUpdate;
    this.onRunComplete = callbacks?.onRunComplete;
    this.onReplayTick = callbacks?.onReplayTick;

    this.bindEvents();
    this.resize();
    this.startLoop();
  }

  public updateSettings(settings: AppSettings): void {
    this.settings = settings;
  }

  public setControlMode(mode: 'pointer-lock' | 'direct'): void {
    this.controlMode = mode;
    if (mode === 'direct' && document.pointerLockElement === this.canvas) {
      document.exitPointerLock();
    }
    this.emitHud();
  }

  public startScenario(
    scenario: ScenarioConfig,
    overrideCm360?: number,
    sensFinderProfileId?: string
  ): void {
    this.replayRun = null;
    this.replayPlaying = false;
    this.scenario = scenario;
    this.baseCm360 = overrideCm360 ?? this.settings.cm360;
    this.sensFinderProfileId = sensFinderProfileId;
    this.running = true;
    this.paused = false;
    this.elapsed = 0;
    this.yaw = 0;
    this.pitch = 0;
    this.score = 0;
    this.hits = 0;
    this.shots = 0;
    this.kills = 0;
    this.ammo = scenario.magazineSize;
    this.reloadTimer = 0;
    this.targets = [];
    this.particles = [];
    this.floats = [];
    this.frames = [];
    this.trail = [];
    this.staticAnchor = { yaw: 0, pitch: 0 };
    this.metronomeAccum = 0;
    this.metronomeStep = 0;
    this.frameSampleAccum = 0;
    this.trackTickAccum = 0;
    audioEngine.resetStreak();

    for (let i = 0; i < scenario.targetCount; i++) {
      this.spawnTarget();
    }
    this.emitHud();
  }

  public stopScenario(emitResult = false): void {
    if (this.running && emitResult && this.scenario && this.elapsed > 1.5) {
      const run = analyzeRunTelemetry({
        id: `run-${Date.now()}`,
        timestamp: Date.now(),
        scenario: this.scenario,
        frames: this.frames,
        score: this.score,
        hits: this.hits,
        shots: this.shots,
        kills: this.kills,
        cm360: this.baseCm360,
        dpi: this.settings.dpi,
        sensFinderProfileId: this.sensFinderProfileId,
      });
      this.running = false;
      if (document.pointerLockElement === this.canvas) document.exitPointerLock();
      this.onRunComplete?.(run);
    } else {
      this.running = false;
      if (document.pointerLockElement === this.canvas) document.exitPointerLock();
    }
    this.emitHud();
  }

  public requestLock(): void {
    if (this.controlMode === 'direct') return;
    if (this.canvas.requestPointerLock) {
      try {
        const promise = this.canvas.requestPointerLock() as unknown as Promise<void> | undefined;
        if (promise && typeof promise.catch === 'function') {
          promise.catch(() => {
            this.controlMode = 'direct';
            this.emitHud();
          });
        }
      } catch {
        this.controlMode = 'direct';
        this.emitHud();
      }
    }
  }

  // --- REPLAY SPACE API ---
  public loadReplay(run: RunTelemetry): void {
    this.running = false;
    this.scenario = null;
    this.replayRun = run;
    this.replayTime = 0;
    this.replayPlaying = false;
    this.onReplayTick?.(0, false);
  }

  public setReplayPlaying(playing: boolean): void {
    if (!this.replayRun) return;
    const maxT = this.getReplayDuration();
    if (playing && this.replayTime >= maxT - 0.05) this.replayTime = 0;
    this.replayPlaying = playing;
    this.onReplayTick?.(this.replayTime, this.replayPlaying);
  }

  public setReplayTime(t: number): void {
    if (!this.replayRun) return;
    this.replayTime = Math.max(0, Math.min(this.getReplayDuration(), t));
    this.onReplayTick?.(this.replayTime, this.replayPlaying);
  }

  public setReplaySpeed(speed: number): void {
    this.replaySpeed = speed;
  }

  public setReplayOverlays(showOptimal: boolean, showTrail: boolean): void {
    this.replayShowOptimal = showOptimal;
    this.replayShowTrail = showTrail;
  }

  public getReplayDuration(): number {
    if (!this.replayRun || this.replayRun.frames.length === 0) return 0;
    return this.replayRun.frames[this.replayRun.frames.length - 1].t;
  }

  public resize(): void {
    const rect = this.canvas.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(320, Math.floor(rect.width));
    const h = Math.max(220, Math.floor(rect.height));
    if (this.canvas.width !== Math.floor(w * dpr) || this.canvas.height !== Math.floor(h * dpr)) {
      this.canvas.width = Math.floor(w * dpr);
      this.canvas.height = Math.floor(h * dpr);
    }
  }

  public destroy(): void {
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.handleResize);
    document.removeEventListener('pointerlockchange', this.handleLockChange);
    window.removeEventListener('mousemove', this.handleMouseMove);
    window.removeEventListener('mouseup', this.handleMouseUp);
    window.removeEventListener('keydown', this.handleKeyDown);
  }

  private bindEvents(): void {
    window.addEventListener('resize', this.handleResize);
    document.addEventListener('pointerlockchange', this.handleLockChange);
    window.addEventListener('mousemove', this.handleMouseMove);
    window.addEventListener('mouseup', this.handleMouseUp);
    window.addEventListener('keydown', this.handleKeyDown);
    this.canvas.addEventListener('mousedown', this.handleMouseDown);
    this.canvas.addEventListener('mouseleave', () => {
      this.lastDirectPos = null;
    });
  }

  private handleResize = () => this.resize();

  private handleLockChange = () => {
    this.locked = document.pointerLockElement === this.canvas;
    this.emitHud();
  };

  private handleKeyDown = (e: KeyboardEvent) => {
    if (!this.running) return;
    if (e.key === 'r' || e.key === 'R') {
      if (this.scenario) {
        this.startScenario(this.scenario, this.baseCm360, this.sensFinderProfileId);
      }
    } else if (e.key === 'Escape') {
      this.paused = true;
      this.emitHud();
    }
  };

  private handleMouseDown = (e: MouseEvent) => {
    if (!this.running || e.button !== 0) return;
    this.paused = false;
    if (this.controlMode === 'pointer-lock' && !this.locked) {
      this.requestLock();
      // Do not count click-to-lock as a shot (matches Oblivity QoL fix!)
      return;
    }
    this.mouseDown = true;
    this.pendingClick = true;
  };

  private handleMouseUp = () => {
    this.mouseDown = false;
  };

  private getEffectiveCm360(): number {
    if (!this.settings.visual.sensRandomizerEnabled) return this.baseCm360;
    const pct = this.settings.visual.sensRandomizerPct / 100;
    const wave = Math.sin(this.elapsed * 0.85) * pct;
    return Math.max(5, this.baseCm360 * (1 + wave));
  }

  private handleMouseMove = (e: MouseEvent) => {
    if (!this.running || this.paused) return;
    const effCm = this.getEffectiveCm360();
    const degPerCount = degPerCountFromCm360(effCm, this.settings.dpi);

    if (this.locked) {
      this.yaw = Math.max(-72, Math.min(72, this.yaw + e.movementX * degPerCount));
      this.pitch = Math.max(-45, Math.min(45, this.pitch - e.movementY * degPerCount));
    } else if (this.controlMode === 'direct') {
      const rect = this.canvas.getBoundingClientRect();
      if (
        e.clientX >= rect.left &&
        e.clientX <= rect.right &&
        e.clientY >= rect.top &&
        e.clientY <= rect.bottom
      ) {
        if (this.lastDirectPos) {
          const dx = e.clientX - this.lastDirectPos.x;
          const dy = e.clientY - this.lastDirectPos.y;
          // Direct-cursor sensitivity scaled for intuitive non-locked play
          const directScale = degPerCount * 1.45;
          this.yaw = Math.max(-72, Math.min(72, this.yaw + dx * directScale));
          this.pitch = Math.max(-45, Math.min(45, this.pitch - dy * directScale));
        }
        this.lastDirectPos = { x: e.clientX, y: e.clientY };
      }
    }
  };

  private startLoop(): void {
    this.lastTime = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
      this.lastTime = now;
      this.update(dt);
      this.render();
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private spawnTarget(avoidIdx = -1): void {
    if (!this.scenario) return;
    const sc = this.scenario;
    let x = 0;
    let y = 0;
    const z = sc.spawnDepth;

    for (let attempt = 0; attempt < 18; attempt++) {
      x = (Math.random() - 0.5) * sc.spawnWidth;
      y = (Math.random() - 0.5) * sc.spawnHeight;
      const tooClose = this.targets.some((t, idx) => {
        if (idx === avoidIdx) return false;
        return Math.hypot(t.x - x, t.y - y) < (t.radius + sc.targetRadius) * 2.25;
      });
      if (!tooClose) break;
    }

    const dir = Math.random() > 0.5 ? 1 : -1;
    const vx = sc.moveSpeed > 0 ? dir * sc.moveSpeed * (0.75 + Math.random() * 0.4) : 0;
    const vy = sc.strafePattern === 'popcorn' ? 5.5 + Math.random() * 4.5 : sc.strafePattern === 'arc' ? sc.moveSpeed * 0.35 : 0;

    const tg: TargetSnapshot = {
      id: this.nextTargetId++,
      x,
      y,
      z,
      vx,
      vy,
      vz: 0,
      radius: sc.targetRadius,
      hp: sc.targetHp,
      maxHp: sc.targetHp,
      shape: sc.targetShape,
      hitFlash: 0,
    };

    if (avoidIdx >= 0 && avoidIdx < this.targets.length) {
      this.targets[avoidIdx] = tg;
    } else {
      this.targets.push(tg);
    }
  }

  private update(dt: number): void {
    // Replay playback progression
    if (this.replayRun) {
      if (this.replayPlaying) {
        this.replayTime += dt * this.replaySpeed;
        const maxT = this.getReplayDuration();
        if (this.replayTime >= maxT) {
          this.replayTime = maxT;
          this.replayPlaying = false;
        }
        this.onReplayTick?.(this.replayTime, this.replayPlaying);
      }
      return;
    }

    if (!this.running || !this.scenario || this.paused) return;
    const sc = this.scenario;

    this.elapsed += dt;
    if (this.elapsed >= sc.durationSec) {
      this.stopScenario(true);
      return;
    }

    if (this.hitmarkerAlpha > 0) this.hitmarkerAlpha = Math.max(0, this.hitmarkerAlpha - dt * 5.2);
    if (this.metronomePulse > 0) this.metronomePulse = Math.max(0, this.metronomePulse - dt * 6);
    if (this.reloadTimer > 0) {
      this.reloadTimer = Math.max(0, this.reloadTimer - dt);
      if (this.reloadTimer === 0) this.ammo = sc.magazineSize;
    }

    // Metronome
    const bpm = sc.metronomeTargetBpm || (this.settings.audio.metronomeEnabled ? this.settings.audio.metronomeBpm : 0);
    if (bpm > 0) {
      const interval = 60 / bpm;
      this.metronomeAccum += dt;
      if (this.metronomeAccum >= interval) {
        this.metronomeAccum -= interval;
        const accent = this.metronomeStep % 4 === 0;
        this.metronomeStep++;
        this.metronomePulse = 1;
        audioEngine.playMetronome(this.settings.audio, accent);
      }
    }

    // Update target physics
    const halfW = sc.spawnWidth * 0.56;
    const halfH = sc.spawnHeight * 0.56;
    for (const tg of this.targets) {
      if (tg.hitFlash > 0) tg.hitFlash = Math.max(0, tg.hitFlash - dt * 5);

      if (sc.strafePattern === 'linear') {
        tg.x += tg.vx * dt;
        if (tg.x > halfW || tg.x < -halfW) {
          tg.x = Math.max(-halfW, Math.min(halfW, tg.x));
          tg.vx *= -1;
        }
      } else if (sc.strafePattern === 'arc') {
        tg.x += tg.vx * dt;
        if (tg.x > halfW || tg.x < -halfW) tg.vx *= -1;
        tg.y = Math.sin(this.elapsed * 2.2 + tg.id * 1.4) * (halfH * 0.65);
      } else if (sc.strafePattern === 'reactive') {
        if (Math.random() < dt * 1.9) {
          tg.vx = (Math.random() > 0.5 ? 1 : -1) * sc.moveSpeed * (0.65 + Math.random() * 0.6);
        }
        if (Math.random() < dt * 1.1) {
          tg.vy = (Math.random() - 0.5) * sc.moveSpeed * 0.48;
        }
        tg.x += tg.vx * dt;
        tg.y += tg.vy * dt;
        if (Math.abs(tg.x) > halfW) {
          tg.x = Math.sign(tg.x) * halfW;
          tg.vx *= -1;
        }
        if (Math.abs(tg.y) > halfH) {
          tg.y = Math.sign(tg.y) * halfH;
          tg.vy *= -1;
        }
      } else if (sc.strafePattern === 'popcorn') {
        tg.vy -= sc.gravity * dt;
        tg.x += tg.vx * dt;
        tg.y += tg.vy * dt;
        if (Math.abs(tg.x) > halfW) {
          tg.x = Math.sign(tg.x) * halfW;
          tg.vx *= -1;
        }
        if (tg.y < -halfH) {
          tg.y = -halfH;
          tg.vy = Math.abs(tg.vy) * sc.bounciness;
          if (tg.vy < 6.5) tg.vy = 8.5 + Math.random() * 3.5;
        }
        if (tg.y > halfH) {
          tg.y = halfH;
          tg.vy = -Math.abs(tg.vy) * 0.7;
        }
      }
    }

    // Shooting / Tracking Hit Detection
    let shotThisFrame = false;
    let hitThisFrame = false;
    let killThisFrame = false;

    const rayHitIndex = this.raycastTargets();

    if (sc.mode === 'click') {
      if (this.pendingClick && this.reloadTimer <= 0) {
        this.pendingClick = false;
        shotThisFrame = true;
        this.shots++;
        if (sc.magazineSize > 0) {
          this.ammo--;
          if (this.ammo <= 0) this.reloadTimer = 0.75;
        }
        if (rayHitIndex >= 0) {
          hitThisFrame = true;
          this.hits++;
          const tg = this.targets[rayHitIndex];
          tg.hp -= 1;
          tg.hitFlash = 1;
          this.hitmarkerAlpha = 1;
          if (tg.hp <= 0) {
            killThisFrame = true;
            this.kills++;
            this.score += 120;
            this.hitmarkerKill = true;
            this.staticAnchor = { yaw: this.yaw, pitch: this.pitch };
            this.spawnShatter(tg);
            this.floats.push({ x: tg.x, y: tg.y + tg.radius, z: tg.z, text: '+120', life: 0.65, color: '#18C964' });
            audioEngine.playHit(this.settings.audio, true);
            this.spawnTarget(rayHitIndex);
            if (sc.reloadOnKill && sc.magazineSize > 0) this.ammo = sc.magazineSize;
          } else {
            this.score += 35;
            this.hitmarkerKill = false;
            audioEngine.playHit(this.settings.audio, false);
          }
        } else {
          this.score = Math.max(0, this.score - 20);
          audioEngine.playMiss(this.settings.audio);
        }
      }
    } else {
      // Track or Switch: continuous beam while mouseDown (or always tracking when locked in pure track mode if holding click)
      this.pendingClick = false;
      this.trackTickAccum += dt;
      const tickRate = 0.05; // 20 Hz damage ticks
      if (this.mouseDown && this.reloadTimer <= 0 && this.trackTickAccum >= tickRate) {
        this.trackTickAccum -= tickRate;
        shotThisFrame = true;
        this.shots++;
        if (rayHitIndex >= 0) {
          hitThisFrame = true;
          this.hits++;
          const tg = this.targets[rayHitIndex];
          tg.hitFlash = 0.85;
          this.hitmarkerAlpha = 0.8;
          this.hitmarkerKill = false;
          if (sc.mode === 'track') {
            this.score += 18;
            if (this.hits % 3 === 0) audioEngine.playHit(this.settings.audio, false);
          } else {
            // Switch mode
            tg.hp -= 5;
            this.score += 14;
            if (tg.hp <= 0) {
              killThisFrame = true;
              this.kills++;
              this.score += 135;
              this.hitmarkerKill = true;
              this.staticAnchor = { yaw: this.yaw, pitch: this.pitch };
              this.spawnShatter(tg);
              this.floats.push({ x: tg.x, y: tg.y + tg.radius, z: tg.z, text: '+135', life: 0.65, color: '#00D1FF' });
              audioEngine.playHit(this.settings.audio, true);
              this.spawnTarget(rayHitIndex);
              if (sc.reloadOnKill && sc.magazineSize > 0) this.ammo = sc.magazineSize;
            } else if (this.hits % 2 === 0) {
              audioEngine.playHit(this.settings.audio, false);
            }
          }
        }
      }
    }

    // Particles & floating score updates
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.vy -= 9.8 * dt;
      p.life -= dt * 2.1;
      if (p.life <= 0) this.particles.splice(i, 1);
    }
    for (let i = this.floats.length - 1; i >= 0; i--) {
      const fl = this.floats[i];
      fl.y += dt * 1.4;
      fl.life -= dt;
      if (fl.life <= 0) this.floats.splice(i, 1);
    }

    // Trail recording
    const lastTr = this.trail[this.trail.length - 1];
    const speed = lastTr ? Math.hypot(this.yaw - lastTr.yaw, this.pitch - lastTr.pitch) / dt : 0;
    this.trail.push({ yaw: this.yaw, pitch: this.pitch, t: this.elapsed, speed });
    while (this.trail.length > 0 && this.elapsed - this.trail[0].t > 0.75) {
      this.trail.shift();
    }

    // Telemetry frame capture at 30 Hz (or immediate on shot/kill events)
    this.frameSampleAccum += dt;
    if (this.frameSampleAccum >= 1 / 30 || shotThisFrame || killThisFrame) {
      this.frameSampleAccum = 0;
      const nearest = this.findClosestTarget();
      const optYaw = nearest ? this.targetAngle(nearest).yaw : null;
      const optPitch = nearest ? this.targetAngle(nearest).pitch : null;
      const deviationDeg =
        optYaw !== null && optPitch !== null ? Math.hypot(this.yaw - optYaw, this.pitch - optPitch) : 0;

      this.frames.push({
        t: Number(this.elapsed.toFixed(3)),
        yaw: Number(this.yaw.toFixed(3)),
        pitch: Number(this.pitch.toFixed(3)),
        targets: this.targets.map((tg) => ({ ...tg })),
        shooting: shotThisFrame,
        hit: hitThisFrame,
        kill: killThisFrame,
        optimalYaw: optYaw !== null ? Number(optYaw.toFixed(3)) : null,
        optimalPitch: optPitch !== null ? Number(optPitch.toFixed(3)) : null,
        deviationDeg: Number(deviationDeg.toFixed(2)),
        speedDegPerSec: Number(speed.toFixed(1)),
      });
      this.emitHud();
    }
  }

  private spawnShatter(tg: TargetSnapshot): void {
    const col = this.settings.visual.targetHitColor;
    for (let i = 0; i < 10; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 2.2 + Math.random() * 4.5;
      this.particles.push({
        x: tg.x,
        y: tg.y,
        z: tg.z,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd + 1.5,
        vz: (Math.random() - 0.5) * 3,
        life: 0.7 + Math.random() * 0.3,
        color: col,
      });
    }
  }

  private targetAngle(tg: TargetSnapshot): { yaw: number; pitch: number } {
    return {
      yaw: (Math.atan2(tg.x, tg.z) * 180) / Math.PI,
      pitch: (Math.atan2(tg.y, Math.hypot(tg.x, tg.z)) * 180) / Math.PI,
    };
  }

  private findClosestTarget(list = this.targets, yaw = this.yaw, pitch = this.pitch): TargetSnapshot | null {
    let best: TargetSnapshot | null = null;
    let bestDist = Infinity;
    for (const tg of list) {
      const a = this.targetAngle(tg);
      const d = Math.hypot(a.yaw - yaw, a.pitch - pitch);
      if (d < bestDist) {
        bestDist = d;
        best = tg;
      }
    }
    return best;
  }

  private raycastTargets(): number {
    const yawRad = (this.yaw * Math.PI) / 180;
    const pitchRad = (this.pitch * Math.PI) / 180;
    const dx = Math.sin(yawRad) * Math.cos(pitchRad);
    const dy = Math.sin(pitchRad);
    const dz = Math.cos(yawRad) * Math.cos(pitchRad);

    let hitIdx = -1;
    let nearestDist = Infinity;

    for (let i = 0; i < this.targets.length; i++) {
      const tg = this.targets[i];
      const dot = tg.x * dx + tg.y * dy + tg.z * dz;
      if (dot <= 0) continue;
      const px = dx * dot - tg.x;
      const py = dy * dot - tg.y;
      const pz = dz * dot - tg.z;
      const perpSq = px * px + py * py + pz * pz;

      // Capsule extends vertically; headshot uses crisp sphere radius
      const hitRadius = tg.shape === 'capsule' ? tg.radius * 1.15 : tg.radius * 1.04;
      const yCheck = tg.shape === 'capsule' ? Math.abs(py) < tg.radius * 1.8 && Math.hypot(px, pz) < tg.radius * 0.95 : perpSq <= hitRadius * hitRadius;

      if (yCheck && dot < nearestDist) {
        nearestDist = dot;
        hitIdx = i;
      }
    }
    return hitIdx;
  }

  private getStretchFactor(aspect: StretchedAspect, nativeAspect: number): number {
    if (aspect === '16:9') return 1;
    const map: Record<StretchedAspect, number> = {
      '16:9': 16 / 9,
      '16:10': 16 / 10,
      '4:3': 4 / 3,
      '5:4': 5 / 4,
      '1:1': 1,
    };
    return nativeAspect / map[aspect];
  }

  private project(
    wx: number,
    wy: number,
    wz: number,
    camYawDeg: number,
    camPitchDeg: number,
    w: number,
    h: number
  ): { sx: number; sy: number; depth: number; scale: number } | null {
    const yawRad = (-camYawDeg * Math.PI) / 180;
    const pitchRad = (-camPitchDeg * Math.PI) / 180;

    // Rotate around Y (yaw)
    const cosY = Math.cos(yawRad);
    const sinY = Math.sin(yawRad);
    const rx = wx * cosY + wz * sinY;
    const rz = -wx * sinY + wz * cosY;

    // Rotate around X (pitch)
    const cosP = Math.cos(pitchRad);
    const sinP = Math.sin(pitchRad);
    const cy = wy * cosP - rz * sinP;
    const cz = wy * sinP + rz * cosP;

    if (cz <= 0.25) return null;

    const nativeAspect = w / h;
    const vFovDeg = computeVerticalFovDeg(this.settings.visual.fov, this.settings.visual.fovType, nativeAspect);
    const focal = (h * 0.5) / Math.tan(((vFovDeg * Math.PI) / 180) * 0.5);
    const stretchX = this.getStretchFactor(this.settings.visual.stretchedAspect, nativeAspect);

    return {
      sx: w * 0.5 + (rx / cz) * focal * stretchX,
      sy: h * 0.5 - (cy / cz) * focal,
      depth: cz,
      scale: focal / cz,
    };
  }

  private projectAngles(
    targetYaw: number,
    targetPitch: number,
    camYaw: number,
    camPitch: number,
    w: number,
    h: number
  ): { sx: number; sy: number } | null {
    const yR = (targetYaw * Math.PI) / 180;
    const pR = (targetPitch * Math.PI) / 180;
    const dist = 16;
    const wx = Math.sin(yR) * Math.cos(pR) * dist;
    const wy = Math.sin(pR) * dist;
    const wz = Math.cos(yR) * Math.cos(pR) * dist;
    const p = this.project(wx, wy, wz, camYaw, camPitch, w, h);
    return p ? { sx: p.sx, sy: p.sy } : null;
  }

  private getReplayFrameAt(t: number): { frame: ReplayFrame; idx: number } | null {
    if (!this.replayRun || this.replayRun.frames.length === 0) return null;
    const fs = this.replayRun.frames;
    let lo = 0;
    let hi = fs.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (fs[mid].t <= t) lo = mid;
      else hi = mid - 1;
    }
    return { frame: fs[lo], idx: lo };
  }

  private render(): void {
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const vis = this.settings.visual;

    // Determine active camera + targets (Live vs Replay vs Idle showcase)
    let camYaw = this.yaw;
    let camPitch = this.pitch;
    let renderTargets = this.targets;
    let replayData: { frame: ReplayFrame; idx: number } | null = null;

    if (this.replayRun) {
      replayData = this.getReplayFrameAt(this.replayTime);
      if (replayData) {
        camYaw = replayData.frame.yaw;
        camPitch = replayData.frame.pitch;
        renderTargets = replayData.frame.targets;
      }
    } else if (!this.running) {
      // Subtle ambient idle arena camera drift
      const idleT = performance.now() * 0.00035;
      camYaw = Math.sin(idleT) * 7;
      camPitch = Math.cos(idleT * 0.8) * 2.5;
    }

    // 1. Background & architectural 3D depth room
    ctx.fillStyle = vis.arenaBg;
    ctx.fillRect(0, 0, w, h);

    this.drawArenaRoom(ctx, camYaw, camPitch, w, h);

    // 2. Render 3D targets sorted back-to-front
    const sorted = [...renderTargets].sort((a, b) => b.z - a.z);
    for (const tg of sorted) {
      this.drawTarget(ctx, tg, camYaw, camPitch, w, h, dpr);
    }

    // 3. Particles & floating score indicators
    for (const p of this.particles) {
      const pr = this.project(p.x, p.y, p.z, camYaw, camPitch, w, h);
      if (!pr) continue;
      ctx.globalAlpha = Math.max(0, Math.min(1, p.life));
      ctx.fillStyle = p.color;
      const r = Math.max(2, pr.scale * 0.09);
      ctx.beginPath();
      ctx.arc(pr.sx, pr.sy, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    for (const fl of this.floats) {
      const pr = this.project(fl.x, fl.y, fl.z, camYaw, camPitch, w, h);
      if (!pr) continue;
      ctx.globalAlpha = Math.max(0, Math.min(1, fl.life * 1.5));
      ctx.fillStyle = fl.color;
      ctx.font = `700 ${Math.round(13 * dpr)}px ui-monospace, SFMono-Regular, monospace`;
      ctx.textAlign = 'center';
      ctx.fillText(fl.text, pr.sx, pr.sy);
    }
    ctx.globalAlpha = 1;

    // 4. Mouse Path Assistance & Trail Overlays (Live or Replay)
    if (replayData && this.replayRun) {
      this.drawReplayOverlays(ctx, replayData.idx, camYaw, camPitch, w, h, dpr);
    } else if (this.running) {
      this.drawPathAssist(ctx, camYaw, camPitch, w, h, dpr);
    }

    // 5. Metronome visual edge pulse
    if (this.metronomePulse > 0.05) {
      ctx.strokeStyle = `rgba(255, 90, 31, ${this.metronomePulse * 0.45})`;
      ctx.lineWidth = 4 * dpr;
      ctx.strokeRect(2 * dpr, 2 * dpr, w - 4 * dpr, h - 4 * dpr);
    }

    // 6. Hitmarker + True 1px Offset Crosshair
    if (this.hitmarkerAlpha > 0.02 || (replayData && replayData.frame.hit)) {
      const alpha = replayData ? (replayData.frame.hit ? 0.9 : 0) : this.hitmarkerAlpha;
      const isKill = replayData ? replayData.frame.kill : this.hitmarkerKill;
      this.drawHitmarker(ctx, w * 0.5, h * 0.5, alpha, isKill, dpr);
    }

    this.drawCrosshair(ctx, w, h, this.settings.crosshair, dpr);
  }

  private drawArenaRoom(
    ctx: CanvasRenderingContext2D,
    camYaw: number,
    camPitch: number,
    w: number,
    h: number
  ): void {
    const vis = this.settings.visual;
    const roomW = 24;
    const roomH = 12;
    const backZ = 22;

    // Back wall subtle gradient fill
    const tl = this.project(-roomW, roomH, backZ, camYaw, camPitch, w, h);
    const tr = this.project(roomW, roomH, backZ, camYaw, camPitch, w, h);
    const br = this.project(roomW, -roomH, backZ, camYaw, camPitch, w, h);
    const bl = this.project(-roomW, -roomH, backZ, camYaw, camPitch, w, h);

    if (tl && tr && br && bl) {
      const grad = ctx.createLinearGradient(0, Math.min(tl.sy, tr.sy), 0, Math.max(bl.sy, br.sy));
      grad.addColorStop(0, vis.wallColor);
      grad.addColorStop(0.55, vis.arenaBg);
      grad.addColorStop(1, '#06080b');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(tl.sx, tl.sy);
      ctx.lineTo(tr.sx, tr.sy);
      ctx.lineTo(br.sx, br.sy);
      ctx.lineTo(bl.sx, bl.sy);
      ctx.closePath();
      ctx.fill();
    }

    ctx.strokeStyle = vis.gridColor;
    ctx.lineWidth = 1;

    // Back wall architectural grid
    ctx.beginPath();
    for (let x = -roomW; x <= roomW; x += 3) {
      const a = this.project(x, -roomH, backZ, camYaw, camPitch, w, h);
      const b = this.project(x, roomH, backZ, camYaw, camPitch, w, h);
      if (a && b) {
        ctx.moveTo(a.sx, a.sy);
        ctx.lineTo(b.sx, b.sy);
      }
    }
    for (let y = -roomH; y <= roomH; y += 3) {
      const a = this.project(-roomW, y, backZ, camYaw, camPitch, w, h);
      const b = this.project(roomW, y, backZ, camYaw, camPitch, w, h);
      if (a && b) {
        ctx.moveTo(a.sx, a.sy);
        ctx.lineTo(b.sx, b.sy);
      }
    }
    ctx.stroke();

    // Floor & ceiling perspective lines
    ctx.globalAlpha = 0.55;
    ctx.beginPath();
    for (let x = -roomW; x <= roomW; x += 4) {
      const f1 = this.project(x, -roomH, 3, camYaw, camPitch, w, h);
      const f2 = this.project(x, -roomH, backZ, camYaw, camPitch, w, h);
      if (f1 && f2) {
        ctx.moveTo(f1.sx, f1.sy);
        ctx.lineTo(f2.sx, f2.sy);
      }
      const c1 = this.project(x, roomH, 3, camYaw, camPitch, w, h);
      const c2 = this.project(x, roomH, backZ, camYaw, camPitch, w, h);
      if (c1 && c2) {
        ctx.moveTo(c1.sx, c1.sy);
        ctx.lineTo(c2.sx, c2.sy);
      }
    }
    for (let z = 6; z <= backZ; z += 4) {
      const fl = this.project(-roomW, -roomH, z, camYaw, camPitch, w, h);
      const fr = this.project(roomW, -roomH, z, camYaw, camPitch, w, h);
      if (fl && fr) {
        ctx.moveTo(fl.sx, fl.sy);
        ctx.lineTo(fr.sx, fr.sy);
      }
    }
    ctx.stroke();
    ctx.globalAlpha = 1;

    // Subtle horizon reference line (tactical head-level cue)
    const hl = this.project(-roomW, 0, backZ, camYaw, camPitch, w, h);
    const hr = this.project(roomW, 0, backZ, camYaw, camPitch, w, h);
    if (hl && hr) {
      ctx.strokeStyle = 'rgba(255, 90, 31, 0.22)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(hl.sx, hl.sy);
      ctx.lineTo(hr.sx, hr.sy);
      ctx.stroke();
    }
  }

  private drawTarget(
    ctx: CanvasRenderingContext2D,
    tg: TargetSnapshot,
    camYaw: number,
    camPitch: number,
    w: number,
    h: number,
    dpr: number
  ): void {
    const p = this.project(tg.x, tg.y, tg.z, camYaw, camPitch, w, h);
    if (!p) return;

    const stretchX = this.getStretchFactor(this.settings.visual.stretchedAspect, w / h);
    const rx = Math.max(4, tg.radius * p.scale * stretchX);
    const ry = Math.max(4, tg.radius * p.scale);
    const baseColor = tg.hitFlash > 0.15 ? this.settings.visual.targetHitColor : this.settings.visual.targetColor;

    // Floor shadow drop cue
    const floorP = this.project(tg.x, -12, tg.z, camYaw, camPitch, w, h);
    if (floorP) {
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.beginPath();
      ctx.ellipse(floorP.sx, floorP.sy, rx * 0.85, Math.max(2, ry * 0.2), 0, 0, Math.PI * 2);
      ctx.fill();
    }

    if (tg.shape === 'capsule') {
      // Tactical humanoid capsule silhouette
      const capH = ry * 3.1;
      const capW = rx * 1.55;
      const grad = ctx.createLinearGradient(p.sx - capW * 0.5, p.sy - capH * 0.5, p.sx + capW * 0.5, p.sy + capH * 0.5);
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.2, baseColor);
      grad.addColorStop(1, '#181c24');

      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.roundRect(p.sx - capW * 0.5, p.sy - capH * 0.5, capW, capH, capW * 0.5);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 1.5 * dpr;
      ctx.stroke();
    } else if (tg.shape === 'headshot') {
      // Subtle shoulders beneath illuminated headshot core
      ctx.fillStyle = 'rgba(35, 42, 56, 0.72)';
      ctx.beginPath();
      ctx.roundRect(p.sx - rx * 1.45, p.sy + ry * 0.9, rx * 2.9, ry * 2.2, rx * 0.6);
      ctx.fill();

      const grad = ctx.createRadialGradient(p.sx - rx * 0.3, p.sy - ry * 0.3, rx * 0.12, p.sx, p.sy, Math.max(rx, ry));
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.35, baseColor);
      grad.addColorStop(1, '#11151d');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(p.sx, p.sy, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Volumetric 3D shaded sphere
      const grad = ctx.createRadialGradient(p.sx - rx * 0.32, p.sy - ry * 0.32, rx * 0.08, p.sx, p.sy, Math.max(rx, ry));
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.28, baseColor);
      grad.addColorStop(0.82, baseColor);
      grad.addColorStop(1, 'rgba(10, 12, 16, 0.95)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(p.sx, p.sy, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
      ctx.lineWidth = 1 * dpr;
      ctx.stroke();
    }

    // Health bar for multi-HP switching targets
    if (tg.maxHp > 1 && tg.maxHp < 5000) {
      const barW = Math.max(28 * dpr, rx * 2.1);
      const barH = 4 * dpr;
      const bx = p.sx - barW * 0.5;
      const by = p.sy - ry - 11 * dpr;
      const frac = Math.max(0, tg.hp / tg.maxHp);
      ctx.fillStyle = 'rgba(10, 13, 18, 0.85)';
      ctx.fillRect(bx, by, barW, barH);
      ctx.fillStyle = frac > 0.45 ? '#00D1FF' : '#FF5A1F';
      ctx.fillRect(bx, by, barW * frac, barH);
    }
  }

  private drawPathAssist(
    ctx: CanvasRenderingContext2D,
    camYaw: number,
    camPitch: number,
    w: number,
    h: number,
    dpr: number
  ): void {
    const mode = this.settings.visual.pathAssistMode;
    const cx = w * 0.5;
    const cy = h * 0.5;

    // Player Mouse Trail
    if (this.settings.visual.showPlayerTrail && this.trail.length > 2) {
      ctx.lineWidth = 2 * dpr;
      for (let i = 1; i < this.trail.length; i++) {
        const a = this.projectAngles(this.trail[i - 1].yaw, this.trail[i - 1].pitch, camYaw, camPitch, w, h);
        const b = this.projectAngles(this.trail[i].yaw, this.trail[i].pitch, camYaw, camPitch, w, h);
        if (!a || !b) continue;
        const alpha = (i / this.trail.length) * 0.65;
        ctx.strokeStyle = `rgba(0, 209, 255, ${alpha.toFixed(2)})`;
        ctx.beginPath();
        ctx.moveTo(a.sx, a.sy);
        ctx.lineTo(b.sx, b.sy);
        ctx.stroke();
      }
    }

    if (mode === 'off' || this.targets.length === 0) return;

    if (mode === 'simple') {
      const nearest = this.findClosestTarget();
      if (!nearest) return;
      const p = this.project(nearest.x, nearest.y, nearest.z, camYaw, camPitch, w, h);
      if (!p) return;
      ctx.strokeStyle = 'rgba(255, 196, 0, 0.65)';
      ctx.lineWidth = 1.5 * dpr;
      ctx.setLineDash([5 * dpr, 4 * dpr]);
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(p.sx, p.sy);
      ctx.stroke();
      ctx.setLineDash([]);
    } else if (mode === 'optimal') {
      // Greedy nearest-neighbor shortest path through all active targets
      const remaining = [...this.targets];
      let curX = cx;
      let curY = cy;
      let curYaw = camYaw;
      let curPitch = camPitch;
      ctx.strokeStyle = 'rgba(24, 201, 100, 0.72)';
      ctx.lineWidth = 1.8 * dpr;
      ctx.beginPath();
      ctx.moveTo(curX, curY);
      while (remaining.length > 0) {
        let bestIdx = 0;
        let bestDist = Infinity;
        for (let i = 0; i < remaining.length; i++) {
          const ang = this.targetAngle(remaining[i]);
          const d = Math.hypot(ang.yaw - curYaw, ang.pitch - curPitch);
          if (d < bestDist) {
            bestDist = d;
            bestIdx = i;
          }
        }
        const next = remaining.splice(bestIdx, 1)[0];
        const p = this.project(next.x, next.y, next.z, camYaw, camPitch, w, h);
        if (p) {
          ctx.lineTo(p.sx, p.sy);
          curX = p.sx;
          curY = p.sy;
        }
        const na = this.targetAngle(next);
        curYaw = na.yaw;
        curPitch = na.pitch;
      }
      ctx.stroke();
    } else if (mode === 'static' && this.staticAnchor) {
      const nearest = this.findClosestTarget();
      if (!nearest) return;
      const a = this.projectAngles(this.staticAnchor.yaw, this.staticAnchor.pitch, camYaw, camPitch, w, h);
      const b = this.project(nearest.x, nearest.y, nearest.z, camYaw, camPitch, w, h);
      if (a && b) {
        ctx.strokeStyle = 'rgba(255, 90, 31, 0.75)';
        ctx.lineWidth = 2 * dpr;
        ctx.beginPath();
        ctx.moveTo(a.sx, a.sy);
        ctx.lineTo(b.sx, b.sy);
        ctx.stroke();
      }
    } else if (mode === 'predict') {
      const nearest = this.findClosestTarget();
      if (!nearest) return;
      const leadTime = 0.22;
      const px = nearest.x + nearest.vx * leadTime;
      const py = nearest.y + nearest.vy * leadTime;
      const curP = this.project(nearest.x, nearest.y, nearest.z, camYaw, camPitch, w, h);
      const leadP = this.project(px, py, nearest.z, camYaw, camPitch, w, h);
      if (curP && leadP) {
        ctx.strokeStyle = 'rgba(0, 209, 255, 0.85)';
        ctx.lineWidth = 1.5 * dpr;
        ctx.beginPath();
        ctx.moveTo(curP.sx, curP.sy);
        ctx.lineTo(leadP.sx, leadP.sy);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(leadP.sx, leadP.sy, 6 * dpr, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  }

  private drawReplayOverlays(
    ctx: CanvasRenderingContext2D,
    frameIdx: number,
    camYaw: number,
    camPitch: number,
    w: number,
    h: number,
    dpr: number
  ): void {
    if (!this.replayRun) return;
    const frames = this.replayRun.frames;
    const cur = frames[frameIdx];

    if (this.replayShowTrail) {
      const start = Math.max(0, frameIdx - 28);
      ctx.lineWidth = 2.4 * dpr;
      for (let i = start + 1; i <= frameIdx; i++) {
        const a = this.projectAngles(frames[i - 1].yaw, frames[i - 1].pitch, camYaw, camPitch, w, h);
        const b = this.projectAngles(frames[i].yaw, frames[i].pitch, camYaw, camPitch, w, h);
        if (!a || !b) continue;
        const frac = (i - start) / Math.max(1, frameIdx - start);
        ctx.strokeStyle = `rgba(0, 209, 255, ${(frac * 0.9).toFixed(2)})`;
        ctx.beginPath();
        ctx.moveTo(a.sx, a.sy);
        ctx.lineTo(b.sx, b.sy);
        ctx.stroke();
      }
    }

    if (this.replayShowOptimal && cur.optimalYaw !== null && cur.optimalPitch !== null) {
      // Find last kill index before current frame to draw ideal straight path from last kill to active target
      let prevKillIdx = Math.max(0, frameIdx - 22);
      for (let i = frameIdx - 1; i >= 0; i--) {
        if (frames[i].kill) {
          prevKillIdx = i;
          break;
        }
      }
      const startPt = this.projectAngles(frames[prevKillIdx].yaw, frames[prevKillIdx].pitch, camYaw, camPitch, w, h);
      const optPt = this.projectAngles(cur.optimalYaw, cur.optimalPitch, camYaw, camPitch, w, h);
      if (startPt && optPt) {
        ctx.strokeStyle = 'rgba(24, 201, 100, 0.85)';
        ctx.lineWidth = 2 * dpr;
        ctx.setLineDash([6 * dpr, 4 * dpr]);
        ctx.beginPath();
        ctx.moveTo(startPt.sx, startPt.sy);
        ctx.lineTo(optPt.sx, optPt.sy);
        ctx.stroke();
        ctx.setLineDash([]);

        // Optimal target ring
        ctx.strokeStyle = 'rgba(24, 201, 100, 0.9)';
        ctx.beginPath();
        ctx.arc(optPt.sx, optPt.sy, 8 * dpr, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  }

  private drawHitmarker(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    alpha: number,
    isKill: boolean,
    dpr: number
  ): void {
    const gap = 5 * dpr;
    const len = (isKill ? 9 : 6) * dpr;
    ctx.strokeStyle = isKill ? `rgba(255, 90, 31, ${alpha})` : `rgba(255, 255, 255, ${alpha})`;
    ctx.lineWidth = (isKill ? 2.2 : 1.5) * dpr;
    ctx.beginPath();
    ctx.moveTo(cx - gap - len, cy - gap - len);
    ctx.lineTo(cx - gap, cy - gap);
    ctx.moveTo(cx + gap + len, cy - gap - len);
    ctx.lineTo(cx + gap, cy - gap);
    ctx.moveTo(cx - gap - len, cy + gap + len);
    ctx.lineTo(cx - gap, cy + gap);
    ctx.moveTo(cx + gap + len, cy + gap + len);
    ctx.lineTo(cx + gap, cy + gap);
    ctx.stroke();
  }

  /**
   * True 1px Crosshair Renderer (matches Oblivity / Valorant top-left center pixel offset for odd thicknesses)
   */
  public drawCrosshair(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    ch: CrosshairConfig,
    dpr = 1
  ): void {
    const thick = Math.max(1, Math.round(ch.thickness));
    const oddOffset = thick % 2 === 1 ? -0.5 : 0;
    const cx = Math.floor(w * 0.5) + oddOffset;
    const cy = Math.floor(h * 0.5) + oddOffset;
    const len = ch.length * dpr;
    const off = ch.offset * dpr;
    const t = thick * (thick === 1 ? 1 : dpr * 0.75);

    ctx.save();
    ctx.globalAlpha = ch.opacity;

    const drawRect = (x: number, y: number, rw: number, rh: number) => {
      if (ch.outline) {
        ctx.fillStyle = `rgba(0, 0, 0, ${ch.outlineOpacity})`;
        ctx.fillRect(Math.round(x - 1), Math.round(y - 1), Math.round(rw + 2), Math.round(rh + 2));
      }
      ctx.fillStyle = ch.color;
      ctx.fillRect(Math.round(x), Math.round(y), Math.round(rw), Math.round(rh));
    };

    if (len > 0) {
      // Left, Right, Bottom
      drawRect(cx - off - len, cy - t * 0.5, len, t);
      drawRect(cx + off, cy - t * 0.5, len, t);
      drawRect(cx - t * 0.5, cy + off, t, len);
      // Top (omitted when T-shape enabled)
      if (!ch.tShape) {
        drawRect(cx - t * 0.5, cy - off - len, t, len);
      }
    }

    if (ch.centerDot) {
      const ds = Math.max(1, Math.round(ch.dotSize));
      const dOff = ds % 2 === 1 ? -0.5 : 0;
      const dcx = Math.floor(w * 0.5) + dOff;
      const dcy = Math.floor(h * 0.5) + dOff;
      drawRect(dcx - ds * 0.5, dcy - ds * 0.5, ds, ds);
    }

    ctx.restore();
  }

  private emitHud(): void {
    if (!this.onHudUpdate) return;
    const sc = this.scenario;
    this.onHudUpdate({
      running: this.running,
      locked: this.locked,
      controlMode: this.controlMode,
      timeLeft: sc ? Math.max(0, sc.durationSec - this.elapsed) : 0,
      score: Math.round(this.score),
      accuracy: this.shots > 0 ? Number(((this.hits / this.shots) * 100).toFixed(1)) : 100,
      kills: this.kills,
      ammo: this.ammo,
      maxAmmo: sc?.magazineSize || 0,
      effectiveCm360: Number(this.getEffectiveCm360().toFixed(2)),
      metronomeBeat: this.metronomePulse > 0.4,
    });
  }
}
