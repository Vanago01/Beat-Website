"use client";

/** Quieter than this counts as silence: -60 dB, far below any intro, far above an exported file's silence. */
const SILENCE = 10 ** (-60 / 20);
/** Shorter silence than this is the gap every MP3 starts with, not part of the beat. */
const MIN_SILENCE_SECONDS = 0.1;
/** Silence is looked for this far in at most (the most a beat's first beat can be: database update 24). */
const MAX_SILENCE_SECONDS = 30;

/**
 * Decodes an audio file in the browser and extracts normalised peak data for
 * waveform rendering, plus the exact duration and how long the file is silent
 * before the music starts (0 unless there's a real gap). Runs once at upload
 * time so listeners never have to download audio just to draw a waveform.
 */
export async function analyzeAudio(file: File, bars = 180): Promise<{ peaks: number[]; duration: number; leadingSilence: number }> {
  const buffer = await file.arrayBuffer();
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new Ctx();
  try {
    const audio = await ctx.decodeAudioData(buffer);
    const channels = Array.from({ length: audio.numberOfChannels }, (_, c) => audio.getChannelData(c));
    const block = Math.max(1, Math.floor(audio.length / bars));
    const stride = Math.max(1, Math.floor(block / 256));
    const peaks: number[] = [];
    for (let i = 0; i < bars; i++) {
      let max = 0;
      const start = i * block;
      const end = Math.min(audio.length, start + block);
      for (const data of channels) {
        for (let j = start; j < end; j += stride) {
          const v = Math.abs(data[j]);
          if (v > max) max = v;
        }
      }
      peaks.push(max);
    }
    const top = Math.max(...peaks, 0.0001);
    return {
      peaks: peaks.map((p) => Math.round((p / top) * 1000) / 1000),
      duration: Math.round(audio.duration),
      leadingSilence: leadingSilence(channels, audio.sampleRate),
    };
  } finally {
    ctx.close().catch(() => undefined);
  }
}

/** Seconds of silence at the start, to the hundredth: 0 for a file that starts straight away. */
export function leadingSilence(channels: Float32Array[], sampleRate: number) {
  const length = Math.min(channels[0]?.length ?? 0, Math.floor(MAX_SILENCE_SECONDS * sampleRate));
  let first = length;
  for (const data of channels) {
    for (let i = 0; i < first; i++) {
      if (Math.abs(data[i]) > SILENCE) {
        first = i;
        break;
      }
    }
  }
  const seconds = first / sampleRate;
  return seconds < MIN_SILENCE_SECONDS ? 0 : Math.floor(seconds * 100) / 100;
}

export function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 ** 2) return `${(bytes / 1024).toFixed(0)} KB`;
  if (bytes < 1024 ** 3) return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
  return `${(bytes / 1024 ** 3).toFixed(2)} GB`;
}
