let audioCtx: AudioContext | null = null;
const SOUND_PREF_KEY = 'settlers_nfld_muted';

export function isSoundMuted(): boolean {
  try {
    return localStorage.getItem(SOUND_PREF_KEY) === 'true';
  } catch {
    return false;
  }
}

export function setSoundMuted(muted: boolean): void {
  try {
    localStorage.setItem(SOUND_PREF_KEY, muted ? 'true' : 'false');
  } catch {
    // ignore storage failures
  }
}

function getContext(): AudioContext | null {
  if (typeof window === 'undefined' || isSoundMuted()) return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(
  freq: number,
  duration: number,
  type: OscillatorType = 'sine',
  gainPeak: number = 0.08,
  delaySec: number = 0
): void {
  const ctx = getContext();
  if (!ctx) return;

  const now = ctx.currentTime + delaySec;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

export const soundFx = {
  placePiece(): void {
    playTone(195, 0.09, 'triangle', 0.12, 0);
    playTone(290, 0.07, 'sine', 0.06, 0.03);
  },
  diceRoll(): void {
    playTone(260, 0.05, 'triangle', 0.07, 0);
    playTone(330, 0.05, 'triangle', 0.07, 0.06);
    playTone(410, 0.08, 'sine', 0.08, 0.12);
  },
  robber(): void {
    playTone(150, 0.18, 'sawtooth', 0.05, 0);
    playTone(115, 0.24, 'triangle', 0.08, 0.08);
  },
  trade(): void {
    playTone(523.25, 0.09, 'sine', 0.07, 0);
    playTone(659.25, 0.14, 'sine', 0.07, 0.07);
  },
  victory(): void {
    playTone(523.25, 0.16, 'triangle', 0.09, 0);
    playTone(659.25, 0.16, 'triangle', 0.09, 0.12);
    playTone(783.99, 0.18, 'triangle', 0.09, 0.24);
    playTone(1046.5, 0.36, 'triangle', 0.11, 0.36);
  },
};
