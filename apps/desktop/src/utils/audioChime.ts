/**
 * Synthesizes crisp, elegant audio earcons using the Web Audio API.
 * 100% offline, requires 0 external audio files, and incurs 0 disk or network latency.
 */
class ChimePlayer {
  private ctx: AudioContext | null = null;

  private getContext(): AudioContext | null {
    if (typeof window === "undefined") return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  /**
   * Plays a pleasant modern wake sound (two rising harmonics: 659Hz [E5] -> 880Hz [A5])
   */
  public playWakeChime(): void {
    try {
      const ctx = this.getContext();
      if (!ctx) return;

      const now = ctx.currentTime;
      const masterGain = ctx.createGain();
      masterGain.gain.setValueAtTime(0.18, now);
      masterGain.connect(ctx.destination);

      // Note 1: E5 (659.25 Hz) - 80ms duration
      const osc1 = ctx.createOscillator();
      const gain1 = ctx.createGain();
      osc1.type = "sine";
      osc1.frequency.setValueAtTime(659.25, now);

      gain1.gain.setValueAtTime(0.001, now);
      gain1.gain.exponentialRampToValueAtTime(0.35, now + 0.015);
      gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.08);

      osc1.connect(gain1);
      gain1.connect(masterGain);
      osc1.start(now);
      osc1.stop(now + 0.08);

      // Note 2: A5 (880.00 Hz) - 130ms duration
      const note2Start = now + 0.075;
      const osc2 = ctx.createOscillator();
      const gain2 = ctx.createGain();
      osc2.type = "sine";
      osc2.frequency.setValueAtTime(880.0, note2Start);

      gain2.gain.setValueAtTime(0.001, note2Start);
      gain2.gain.exponentialRampToValueAtTime(0.45, note2Start + 0.018);
      gain2.gain.exponentialRampToValueAtTime(0.001, note2Start + 0.14);

      osc2.connect(gain2);
      gain2.connect(masterGain);
      osc2.start(note2Start);
      osc2.stop(note2Start + 0.14);
    } catch (e) {
      console.warn("[AudioChime] Failed to play wake chime:", e);
    }
  }

  /**
   * Plays a soft rising prompt sound when dictation starts listening (523Hz [C5] -> 659Hz [E5])
   */
  public playStartChime(): void {
    try {
      const ctx = this.getContext();
      if (!ctx) return;

      const now = ctx.currentTime;
      const masterGain = ctx.createGain();
      masterGain.gain.setValueAtTime(0.15, now);
      masterGain.connect(ctx.destination);

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(523.25, now);
      osc.frequency.exponentialRampToValueAtTime(659.25, now + 0.07);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(0.3, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);

      osc.connect(gain);
      gain.connect(masterGain);
      osc.start(now);
      osc.stop(now + 0.09);
    } catch (e) {
      console.warn("[AudioChime] Failed to play start chime:", e);
    }
  }

  /**
   * Plays a crisp, satisfying confirmation sound when text is transcribed & inserted (659Hz -> 880Hz)
   */
  public playSuccessChime(): void {
    try {
      const ctx = this.getContext();
      if (!ctx) return;

      const now = ctx.currentTime;
      const masterGain = ctx.createGain();
      masterGain.gain.setValueAtTime(0.16, now);
      masterGain.connect(ctx.destination);

      // Note 1: 587.33 Hz [D5]
      const osc1 = ctx.createOscillator();
      const gain1 = ctx.createGain();
      osc1.type = "sine";
      osc1.frequency.setValueAtTime(587.33, now);

      gain1.gain.setValueAtTime(0.001, now);
      gain1.gain.exponentialRampToValueAtTime(0.35, now + 0.012);
      gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.07);

      osc1.connect(gain1);
      gain1.connect(masterGain);
      osc1.start(now);
      osc1.stop(now + 0.07);

      // Note 2: 880.00 Hz [A5]
      const note2Start = now + 0.065;
      const osc2 = ctx.createOscillator();
      const gain2 = ctx.createGain();
      osc2.type = "sine";
      osc2.frequency.setValueAtTime(880.0, note2Start);

      gain2.gain.setValueAtTime(0.001, note2Start);
      gain2.gain.exponentialRampToValueAtTime(0.4, note2Start + 0.015);
      gain2.gain.exponentialRampToValueAtTime(0.001, note2Start + 0.12);

      osc2.connect(gain2);
      gain2.connect(masterGain);
      osc2.start(note2Start);
      osc2.stop(note2Start + 0.12);
    } catch (e) {
      console.warn("[AudioChime] Failed to play success chime:", e);
    }
  }

  /**
   * Plays a subtle descending blip when dictation is cancelled or dismissed (440Hz [A4] -> 330Hz [E4])
   */
  public playCancelChime(): void {
    try {
      const ctx = this.getContext();
      if (!ctx) return;

      const now = ctx.currentTime;
      const masterGain = ctx.createGain();
      masterGain.gain.setValueAtTime(0.12, now);
      masterGain.connect(ctx.destination);

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(440.0, now);
      osc.frequency.exponentialRampToValueAtTime(329.63, now + 0.08);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(0.25, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.085);

      osc.connect(gain);
      gain.connect(masterGain);
      osc.start(now);
      osc.stop(now + 0.085);
    } catch (e) {
      console.warn("[AudioChime] Failed to play cancel chime:", e);
    }
  }
}

export const audioChime = new ChimePlayer();
