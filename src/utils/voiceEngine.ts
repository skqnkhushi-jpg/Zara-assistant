import type { ZaraEmotion } from '../types/zara';

let activeAudioEl: HTMLAudioElement | null = null;
let activeAudioUrl: string | null = null;
let rafId: number | null = null;
let fallbackInterval: number | null = null;

export function stopZaraSpeech(onLevel?: (level: number) => void, onEnd?: () => void) {
  if (rafId !== null) {
    cancelAnimationFrame(rafId);
    rafId = null;
  }
  if (fallbackInterval !== null) {
    window.clearInterval(fallbackInterval);
    fallbackInterval = null;
  }
  if (activeAudioEl) {
    activeAudioEl.pause();
    activeAudioEl.currentTime = 0;
    activeAudioEl = null;
  }
  if (activeAudioUrl) {
    URL.revokeObjectURL(activeAudioUrl);
    activeAudioUrl = null;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
  onLevel?.(0);
  onEnd?.();
}

export async function playWavBase64WithLipSync(
  base64: string,
  mimeType: string = 'audio/wav',
  callbacks: {
    onStart?: () => void;
    onLevel?: (level: number) => void;
    onEnd?: () => void;
  },
): Promise<boolean> {
  stopZaraSpeech();

  try {
    const binary = window.atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }

    const blob = new Blob([bytes.buffer], { type: mimeType || 'audio/wav' });
    const url = URL.createObjectURL(blob);
    const audio = new Audio(url);
    activeAudioEl = audio;
    activeAudioUrl = url;

    let audioCtx: AudioContext | null = null;
    let analyser: AnalyserNode | null = null;
    let dataArray: Uint8Array<ArrayBuffer> | null = null;

    try {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      audioCtx = new Ctx();
      const source = audioCtx.createMediaElementSource(audio);
      analyser = audioCtx.createAnalyser();
      analyser.fftSize = 128;
      source.connect(analyser);
      analyser.connect(audioCtx.destination);
      dataArray = new Uint8Array(analyser.frequencyBinCount);
    } catch {
      analyser = null;
    }

    const updateMeter = () => {
      if (!activeAudioEl || activeAudioEl.paused || activeAudioEl.ended) {
        return;
      }
      if (analyser && dataArray) {
        analyser.getByteFrequencyData(dataArray);
        let sum = 0;
        for (let i = 0; i < dataArray.length; i++) {
          sum += dataArray[i];
        }
        const avg = sum / dataArray.length;
        const normalized = Math.min(1, Math.max(0.08, avg / 95));
        callbacks.onLevel?.(normalized);
      } else {
        const pulse = 0.35 + Math.abs(Math.sin(performance.now() / 110)) * 0.5;
        callbacks.onLevel?.(pulse);
      }
      rafId = requestAnimationFrame(updateMeter);
    };

    audio.onplay = () => {
      callbacks.onStart?.();
      rafId = requestAnimationFrame(updateMeter);
    };

    audio.onended = () => {
      stopZaraSpeech(callbacks.onLevel, callbacks.onEnd);
      audioCtx?.close().catch(() => {});
    };

    audio.onerror = () => {
      stopZaraSpeech(callbacks.onLevel, callbacks.onEnd);
      audioCtx?.close().catch(() => {});
    };

    await audio.play();
    return true;
  } catch {
    stopZaraSpeech(callbacks.onLevel, callbacks.onEnd);
    return false;
  }
}

function getCutePitchAndRate(emotion: ZaraEmotion): { pitch: number; rate: number } {
  switch (emotion) {
    case 'excited':
    case 'playful':
      return { pitch: 1.28, rate: 1.06 };
    case 'loving':
    case 'shy':
      return { pitch: 1.24, rate: 0.96 };
    case 'sad':
    case 'caring':
      return { pitch: 1.14, rate: 0.92 };
    case 'coding':
      return { pitch: 1.18, rate: 1.02 };
    default:
      return { pitch: 1.22, rate: 1.0 };
  }
}

function pickBestVoice(text: string): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return null;
  }
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return null;

  const hasBengali = /[\u0980-\u09FF]/.test(text);
  if (hasBengali) {
    const bnFemale = voices.find(
      (v) =>
        v.lang.toLowerCase().startsWith('bn') &&
        /female|woman|tanisha|bashkar|google/i.test(v.name),
    );
    if (bnFemale) return bnFemale;
    const bnAny = voices.find((v) => v.lang.toLowerCase().startsWith('bn'));
    if (bnAny) return bnAny;
  }

  const enCute = voices.find(
    (v) =>
      v.lang.toLowerCase().startsWith('en') &&
      /samantha|aria|jenny|zira|karen|google us english|female/i.test(v.name),
  );
  return enCute || voices.find((v) => v.lang.toLowerCase().startsWith('en')) || voices[0];
}

export function speakWithCuteBrowserVoice(
  text: string,
  emotion: ZaraEmotion,
  callbacks: {
    onStart?: () => void;
    onLevel?: (level: number) => void;
    onEnd?: () => void;
  },
): boolean {
  stopZaraSpeech();

  if (typeof window === 'undefined' || !('speechSynthesis' in window) || !text.trim()) {
    callbacks.onEnd?.();
    return false;
  }

  const utterance = new SpeechSynthesisUtterance(text);
  const hasBengali = /[\u0980-\u09FF]/.test(text);
  utterance.lang = hasBengali ? 'bn-BD' : 'en-US';

  const voice = pickBestVoice(text);
  if (voice) {
    utterance.voice = voice;
  }

  const { pitch, rate } = getCutePitchAndRate(emotion);
  utterance.pitch = pitch;
  utterance.rate = rate;

  utterance.onstart = () => {
    callbacks.onStart?.();
    fallbackInterval = window.setInterval(() => {
      const level = 0.25 + Math.abs(Math.sin(performance.now() / 95)) * 0.65;
      callbacks.onLevel?.(level);
    }, 60);
  };

  utterance.onend = () => {
    stopZaraSpeech(callbacks.onLevel, callbacks.onEnd);
  };

  utterance.onerror = () => {
    stopZaraSpeech(callbacks.onLevel, callbacks.onEnd);
  };

  window.speechSynthesis.speak(utterance);
  return true;
}

/**
 * Built-in gentle Web Audio lo-fi comfort chord loop (no external MP3 dependencies).
 */
export class ComfortMusicPlayer {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private timer: number | null = null;
  private step = 0;

  private readonly chords = [
    [261.63, 329.63, 392.0, 493.88], // Cmaj7
    [220.0, 261.63, 329.63, 392.0],  // Am7
    [174.61, 220.0, 261.63, 329.63], // Fmaj7
    [196.0, 246.94, 293.66, 392.0],  // G6
  ];

  start() {
    if (this.ctx) return;
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    this.ctx = new Ctx();
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = 0.08;
    this.masterGain.connect(this.ctx.destination);

    const playChord = () => {
      if (!this.ctx || !this.masterGain) return;
      const chord = this.chords[this.step % this.chords.length];
      this.step += 1;
      const now = this.ctx.currentTime;

      chord.forEach((freq, idx) => {
        if (!this.ctx || !this.masterGain) return;
        const osc = this.ctx.createOscillator();
        const env = this.ctx.createGain();
        osc.type = idx === 0 ? 'sine' : 'triangle';
        osc.frequency.setValueAtTime(freq, now + idx * 0.08);

        env.gain.setValueAtTime(0.0001, now + idx * 0.08);
        env.gain.exponentialRampToValueAtTime(0.18 / chord.length, now + idx * 0.08 + 0.35);
        env.gain.exponentialRampToValueAtTime(0.0001, now + 3.2);

        osc.connect(env);
        env.connect(this.masterGain);
        osc.start(now + idx * 0.08);
        osc.stop(now + 3.3);
      });
    };

    playChord();
    this.timer = window.setInterval(playChord, 3200);
  }

  stop() {
    if (this.timer !== null) {
      window.clearInterval(this.timer);
      this.timer = null;
    }
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
      this.masterGain = null;
    }
  }
}
