import type { GameSettings, WeaponId } from './types';

class GameAudioEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private settings: GameSettings = {
    masterVolume: 0.7,
    sfxVolume: 0.85,
    musicEnabled: true,
    screenShake: true,
    touchControlsMode: 'auto',
  };
  private musicTimer: ReturnType<typeof setInterval> | null = null;
  private musicStep = 0;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  updateSettings(settings: GameSettings): void {
    this.settings = settings;
    if (!settings.musicEnabled || this.muted) {
      this.stopMusic();
    }
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted) {
      this.stopMusic();
    }
  }

  isMuted(): boolean {
    return this.muted;
  }

  private getGainLevel(base = 0.25): number {
    if (this.muted) return 0;
    return base * this.settings.masterVolume * this.settings.sfxVolume;
  }

  playWeaponFire(weaponId: WeaponId): void {
    const gainLevel = this.getGainLevel(0.24);
    if (gainLevel <= 0.001) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const pitchJitter = 0.94 + Math.random() * 0.12;

    if (weaponId === 'shotgun' || weaponId === 'rocket_launcher') {
      this.playNoiseBurst(
        ctx,
        now,
        weaponId === 'rocket_launcher' ? 0.28 : 0.18,
        weaponId === 'rocket_launcher' ? 380 : 750,
        gainLevel * 1.15
      );
      this.playTone(
        ctx,
        now,
        weaponId === 'rocket_launcher' ? 'sawtooth' : 'triangle',
        140 * pitchJitter,
        45,
        0.2,
        gainLevel
      );
    } else if (weaponId === 'sniper_rifle') {
      this.playNoiseBurst(ctx, now, 0.22, 1600, gainLevel * 1.2);
      this.playTone(ctx, now, 'sawtooth', 520 * pitchJitter, 110, 0.24, gainLevel);
    } else if (weaponId === 'pistol') {
      this.playNoiseBurst(ctx, now, 0.08, 1900, gainLevel * 0.75);
      this.playTone(ctx, now, 'square', 360 * pitchJitter, 130, 0.09, gainLevel * 0.6);
    } else {
      // Assault rifle / Machine gun
      this.playNoiseBurst(ctx, now, 0.075, 1400, gainLevel * 0.75);
      this.playTone(
        ctx,
        now,
        'sawtooth',
        (weaponId === 'machine_gun' ? 220 : 280) * pitchJitter,
        95,
        0.08,
        gainLevel * 0.55
      );
    }
  }

  playExplosion(): void {
    const gainLevel = this.getGainLevel(0.38);
    if (gainLevel <= 0.001) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.playNoiseBurst(ctx, now, 0.45, 420, gainLevel);
    this.playTone(ctx, now, 'sine', 120, 28, 0.42, gainLevel);
  }

  playJump(): void {
    const gainLevel = this.getGainLevel(0.14);
    if (gainLevel <= 0.001) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.playTone(ctx, ctx.currentTime, 'sine', 210, 420, 0.1, gainLevel);
  }

  playHit(): void {
    const gainLevel = this.getGainLevel(0.14);
    if (gainLevel <= 0.001) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.playTone(ctx, ctx.currentTime, 'triangle', 740, 320, 0.06, gainLevel);
  }

  playKill(): void {
    const gainLevel = this.getGainLevel(0.2);
    if (gainLevel <= 0.001) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.playTone(ctx, now, 'triangle', 523.25, 523.25, 0.08, gainLevel);
    this.playTone(ctx, now + 0.07, 'triangle', 659.25, 659.25, 0.1, gainLevel);
    this.playTone(ctx, now + 0.14, 'triangle', 783.99, 783.99, 0.14, gainLevel);
  }

  playPickup(): void {
    const gainLevel = this.getGainLevel(0.18);
    if (gainLevel <= 0.001) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.playTone(ctx, now, 'sine', 440, 660, 0.09, gainLevel);
    this.playTone(ctx, now + 0.08, 'sine', 660, 880, 0.11, gainLevel);
  }

  playReload(): void {
    const gainLevel = this.getGainLevel(0.12);
    if (gainLevel <= 0.001) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.playTone(ctx, now, 'square', 320, 480, 0.05, gainLevel);
  }

  playGrenadeThrow(): void {
    const gainLevel = this.getGainLevel(0.16);
    if (gainLevel <= 0.001) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.playTone(ctx, ctx.currentTime, 'sine', 340, 170, 0.12, gainLevel);
  }

  startMusic(): void {
    if (this.muted || !this.settings.musicEnabled) return;
    if (this.musicTimer) return;

    const bassline = [110, 110, 146.83, 130.81, 98, 98, 130.81, 146.83];
    const lead = [440, 0, 523.25, 587.33, 493.88, 0, 392, 440];

    this.musicTimer = setInterval(() => {
      if (this.muted || !this.settings.musicEnabled || !this.ctx) return;
      if (this.ctx.state !== 'running') return;
      const vol = 0.055 * this.settings.masterVolume;
      if (vol <= 0.001) return;
      const now = this.ctx.currentTime;
      const i = this.musicStep % bassline.length;
      this.playTone(this.ctx, now, 'triangle', bassline[i], bassline[i] * 0.98, 0.16, vol);
      if (lead[i] > 0 && this.musicStep % 2 === 0) {
        this.playTone(this.ctx, now, 'sine', lead[i], lead[i], 0.12, vol * 0.65);
      }
      this.musicStep++;
    }, 210);
  }

  stopMusic(): void {
    if (this.musicTimer) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  private playTone(
    ctx: AudioContext,
    startTime: number,
    type: OscillatorType,
    startFreq: number,
    endFreq: number,
    duration: number,
    volume: number
  ): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(startFreq, startTime);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), startTime + duration);
    gain.gain.setValueAtTime(volume, startTime);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.01);
  }

  private playNoiseBurst(
    ctx: AudioContext,
    startTime: number,
    duration: number,
    cutoffHz: number,
    volume: number
  ): void {
    const sampleCount = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / sampleCount);
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(cutoffHz, startTime);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, startTime);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(startTime);
    src.stop(startTime + duration + 0.01);
  }
}

export const audioEngine = new GameAudioEngine();
