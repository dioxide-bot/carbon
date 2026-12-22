import { AudioConfig, HitSoundType } from '../types';

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private streak = 0;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public resetStreak(): void {
    this.streak = 0;
  }

  public playHit(cfg: AudioConfig, isKill: boolean): void {
    if (cfg.masterVolume <= 0.001) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    this.streak = Math.min(16, this.streak + 1);
    const pitchMult = cfg.pitchRamp ? 1 + (this.streak - 1) * 0.028 : 1;
    const vol = Math.max(0.01, Math.min(1, cfg.masterVolume)) * 0.34;
    const now = ctx.currentTime;

    this.synthHit(ctx, cfg.hitSound, pitchMult, vol, now);

    if (isKill && cfg.killChime) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(1180 * pitchMult, now + 0.012);
      osc.frequency.exponentialRampToValueAtTime(1760 * pitchMult, now + 0.085);
      gain.gain.setValueAtTime(vol * 0.65, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.12);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + 0.012);
      osc.stop(now + 0.13);
    }
  }

  public playMiss(cfg: AudioConfig): void {
    this.streak = 0;
    if (cfg.masterVolume <= 0.001) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(170, now);
    osc.frequency.exponentialRampToValueAtTime(95, now + 0.045);
    gain.gain.setValueAtTime(cfg.masterVolume * 0.1, now);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.05);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.055);
  }

  public playMetronome(cfg: AudioConfig, isAccent: boolean): void {
    if (cfg.masterVolume <= 0.001) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(isAccent ? 1320 : 880, now);
    gain.gain.setValueAtTime(cfg.masterVolume * (isAccent ? 0.22 : 0.13), now);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.032);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.036);
  }

  public playUiClick(cfg: AudioConfig): void {
    if (!cfg.uiSfx || cfg.masterVolume <= 0.001) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(620, now);
    osc.frequency.exponentialRampToValueAtTime(410, now + 0.022);
    gain.gain.setValueAtTime(cfg.masterVolume * 0.07, now);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.026);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.028);
  }

  private synthHit(
    ctx: AudioContext,
    type: HitSoundType,
    pitch: number,
    vol: number,
    now: number
  ): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    if (type === 'crisp') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(980 * pitch, now);
      osc.frequency.exponentialRampToValueAtTime(420 * pitch, now + 0.045);
      gain.gain.setValueAtTime(vol, now);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.05);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.055);
      return;
    }

    if (type === 'carbon') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(1480 * pitch, now);
      osc.frequency.exponentialRampToValueAtTime(640 * pitch, now + 0.035);
      gain.gain.setValueAtTime(vol * 1.05, now);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.045);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.048);
      return;
    }

    if (type === 'valorant') {
      osc.type = 'sawtooth';
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1800 * pitch, now);
      filter.Q.setValueAtTime(3.2, now);
      osc.frequency.setValueAtTime(840 * pitch, now);
      osc.frequency.exponentialRampToValueAtTime(1260 * pitch, now + 0.055);
      gain.gain.setValueAtTime(vol * 0.9, now);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.068);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.072);
      return;
    }

    if (type === 'bubble') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(390 * pitch, now);
      osc.frequency.exponentialRampToValueAtTime(1020 * pitch, now + 0.055);
      gain.gain.setValueAtTime(vol, now);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.065);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.07);
      return;
    }

    // thud
    osc.type = 'sine';
    osc.frequency.setValueAtTime(260 * pitch, now);
    osc.frequency.exponentialRampToValueAtTime(92, now + 0.06);
    gain.gain.setValueAtTime(vol * 1.15, now);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.07);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.075);
  }
}

export const audioEngine = new AudioEngine();
