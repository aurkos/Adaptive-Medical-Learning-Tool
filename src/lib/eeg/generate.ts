import { mulberry32, pick, randRange } from "../ecg/rng";
import { EEG_BY_ID, EEG_DIFFICULTY_POOL, type EegPatternId } from "./patterns";

export const EEG_SAMPLE_RATE = 250;
export const EEG_SECONDS = 30;

export const EEG_MONTAGE: Array<[string, string]> = [
  ["Fp1", "F7"],
  ["F7", "T3"],
  ["T3", "T5"],
  ["T5", "O1"],
  ["Fp2", "F8"],
  ["F8", "T4"],
  ["T4", "T6"],
  ["T6", "O2"],
  ["Fp1", "F3"],
  ["F3", "C3"],
  ["C3", "P3"],
  ["P3", "O1"],
  ["Fp2", "F4"],
  ["F4", "C4"],
  ["C4", "P4"],
  ["P4", "O2"],
];

const ELECTRODES = [...new Set(EEG_MONTAGE.flat())];

export interface GeneratedEeg {
  pattern: EegPatternId;
  seed: number;
  difficulty: "beginner" | "intermediate" | "advanced";
  sampleRate: number;
  durationSec: number;
  channels: Array<{ label: string; samples: number[] }>;
  truth: {
    keyFeatures: string[];
    posteriorAlpha: boolean;
    focal: boolean;
  };
}

function electrodeIndex(name: string): number {
  return ELECTRODES.indexOf(name);
}

function posteriorWeight(name: string): number {
  if (name.startsWith("O")) return 1;
  if (name.startsWith("P") || name === "T5" || name === "T6") return 0.72;
  if (name.startsWith("C") || name === "T3" || name === "T4") return 0.28;
  return 0.08;
}

function leftTemporalWeight(name: string): number {
  if (name === "T3") return 1;
  if (name === "T5" || name === "F7") return 0.75;
  if (name === "C3" || name === "P3") return 0.35;
  if (name === "O1") return 0.2;
  return 0.05;
}

function temporalWeight(name: string): number {
  if (name === "T3" || name === "T4" || name === "F7" || name === "F8") return 1;
  if (name === "T5" || name === "T6") return 0.7;
  return 0.12;
}

function blinkWeight(name: string): number {
  if (name.startsWith("Fp")) return 1;
  if (name.startsWith("F")) return 0.22;
  if (name.startsWith("C") || name === "T3" || name === "T4") return 0.06;
  return 0.02;
}

function burstGain(name: string): number {
  if (name.startsWith("Fp") || name.startsWith("F")) return 1.15;
  if (name.startsWith("C") || name === "T3" || name === "T4") return 0.95;
  return 0.62;
}

function anteriorWeight(name: string): number {
  if (name.startsWith("Fp")) return 1;
  if (name.startsWith("F")) return 0.78;
  if (name.startsWith("C") || name === "T3" || name === "T4") return 0.56;
  if (name.startsWith("P") || name === "T5" || name === "T6") return 0.34;
  return 0.14;
}

function addSine(target: Float64Array, sampleRate: number, freq: number, amp: number, phase: number) {
  for (let i = 0; i < target.length; i += 1) {
    target[i] += amp * Math.sin(2 * Math.PI * freq * (i / sampleRate) + phase);
  }
}

function spikeWaveSample(t: number, freq: number): number {
  const phase = (t * freq) % 1;
  const spike = phase < 0.04 ? Math.sin((phase / 0.04) * Math.PI) : 0;
  const wave = phase >= 0.07 && phase < 0.62 ? -Math.sin(((phase - 0.07) / 0.55) * Math.PI) : 0;
  return spike * 1.35 + wave;
}

export function generateEeg(
  pattern: EegPatternId,
  difficulty: "beginner" | "intermediate" | "advanced",
  seed: number,
): GeneratedEeg {
  const rand = mulberry32(seed >>> 0);
  const length = EEG_SAMPLE_RATE * EEG_SECONDS;
  const traces = Object.fromEntries(ELECTRODES.map((name) => [name, new Float64Array(length)])) as Record<
    string,
    Float64Array
  >;
  const alphaHz = randRange(rand, 9.2, 10.6);
  const alphaPhase = randRange(rand, 0, Math.PI * 2);
  const slowHz = randRange(rand, 3.4, 4.5);
  const slowPhase = randRange(rand, 0, Math.PI * 2);
  const noise = difficulty === "beginner" ? 2.2 : difficulty === "intermediate" ? 3.2 : 4.4;

  for (const name of ELECTRODES) {
    const trace = traces[name];
    if (pattern === "normal_awake" || pattern === "eye_blink" || pattern === "muscle_artifact" || pattern === "focal_spikes") {
      addSine(trace, EEG_SAMPLE_RATE, alphaHz, 56 * posteriorWeight(name), alphaPhase);
      addSine(trace, EEG_SAMPLE_RATE, 18, 6 * (1 - posteriorWeight(name) * 0.4), alphaPhase / 2);
    } else if (pattern === "focal_slowing") {
      addSine(
        trace,
        EEG_SAMPLE_RATE,
        alphaHz,
        42 * posteriorWeight(name) * (1 - leftTemporalWeight(name) * 0.7),
        alphaPhase,
      );
    } else if (pattern === "normal_sleep") {
      addSine(trace, EEG_SAMPLE_RATE, 5.5, 18 * (0.55 + 0.45 * anteriorWeight(name)), slowPhase);
    } else if (pattern === "generalized_slowing") {
      addSine(trace, EEG_SAMPLE_RATE, slowHz, 78 * (0.5 + 0.5 * anteriorWeight(name)), slowPhase);
      addSine(trace, EEG_SAMPLE_RATE, 6.4, 16 * (0.55 + 0.45 * anteriorWeight(name)), slowPhase / 3);
    }

    for (let i = 0; i < length; i += 1) {
      trace[i] += (rand() * 2 - 1) * noise;
    }
  }

  if (pattern === "normal_sleep") {
    for (let start = 1.2; start < EEG_SECONDS - 1; start += randRange(rand, 3.2, 4.6)) {
      for (const name of ELECTRODES) {
        const weight = name.startsWith("C") ? 1 : name.startsWith("F") || name.startsWith("P") ? 0.62 : 0.28 + 0.2 * anteriorWeight(name);
        for (let i = 0; i < EEG_SAMPLE_RATE; i += 1) {
          const t = i / EEG_SAMPLE_RATE;
          const envelope = Math.sin(Math.PI * Math.min(1, t / 0.9));
          const index = Math.round((start + t) * EEG_SAMPLE_RATE);
          if (index < length) traces[name][index] += 28 * weight * envelope * Math.sin(2 * Math.PI * 13.2 * t);
        }
      }
    }
    for (const at of [4.5, 12.5, 21]) {
      for (const name of ELECTRODES) {
        const weight = 0.35 + 0.65 * anteriorWeight(name);
        for (let i = 0; i < Math.round(0.7 * EEG_SAMPLE_RATE); i += 1) {
          const t = i / EEG_SAMPLE_RATE;
          const wave = t < 0.28 ? -Math.sin((t / 0.28) * Math.PI) : Math.sin(((t - 0.28) / 0.42) * Math.PI);
          const index = Math.round(at * EEG_SAMPLE_RATE) + i;
          if (index < length) traces[name][index] += 90 * weight * wave;
        }
      }
    }
  }

  if (pattern === "focal_slowing") {
    for (const name of ELECTRODES) {
      addSine(traces[name], EEG_SAMPLE_RATE, 2.4, 70 * leftTemporalWeight(name), 0.4);
    }
  }

  if (pattern === "spike_wave_3hz") {
    for (let i = 0; i < length; i += 1) {
      const t = i / EEG_SAMPLE_RATE;
      const value = spikeWaveSample(t, 3) * 150;
      for (const name of ELECTRODES) traces[name][i] += value * (0.42 + 0.7 * anteriorWeight(name));
    }
  }

  if (pattern === "focal_spikes") {
    for (let at = 0.8; at < EEG_SECONDS - 0.3; at += randRange(rand, 1.3, 2.1)) {
      for (const name of ELECTRODES) {
        const weight = leftTemporalWeight(name);
        for (let i = 0; i < Math.round(0.09 * EEG_SAMPLE_RATE); i += 1) {
          const t = i / EEG_SAMPLE_RATE;
          const spike = -Math.sin((t / 0.09) * Math.PI);
          const index = Math.round(at * EEG_SAMPLE_RATE) + i;
          if (index < length) traces[name][index] += 110 * weight * spike;
        }
      }
    }
  }

  if (pattern === "burst_suppression") {
    for (const name of ELECTRODES) traces[name].fill(0);
    let t = 0.2;
    while (t < EEG_SECONDS) {
      const burst = randRange(rand, 0.8, 1.3);
      const flat = randRange(rand, 2.2, 3.6);
      for (const name of ELECTRODES) {
        for (let i = 0; i < Math.round(burst * EEG_SAMPLE_RATE); i += 1) {
          const index = Math.round(t * EEG_SAMPLE_RATE) + i;
          if (index >= length) break;
          const local = i / EEG_SAMPLE_RATE;
          traces[name][index] =
            burstGain(name) *
            (70 * Math.sin(2 * Math.PI * 6 * local) + 36 * Math.sin(2 * Math.PI * 14 * local + 0.4) + (rand() * 2 - 1) * 6);
        }
        for (let i = 0; i < Math.round(flat * EEG_SAMPLE_RATE); i += 1) {
          const index = Math.round((t + burst) * EEG_SAMPLE_RATE) + i;
          if (index >= length) break;
          traces[name][index] = (rand() * 2 - 1) * 2.5;
        }
      }
      t += burst + flat;
    }
  }

  if (pattern === "eye_blink") {
    for (let at = 1.1; at < EEG_SECONDS - 0.5; at += randRange(rand, 2.4, 3.6)) {
      for (const name of ELECTRODES) {
        const weight = blinkWeight(name);
        for (let i = 0; i < Math.round(0.32 * EEG_SAMPLE_RATE); i += 1) {
          const t = i / EEG_SAMPLE_RATE;
          const blink = Math.sin((t / 0.32) * Math.PI);
          const index = Math.round(at * EEG_SAMPLE_RATE) + i;
          if (index < length) traces[name][index] += 78 * weight * blink;
        }
      }
    }
  }

  if (pattern === "muscle_artifact") {
    for (const name of ELECTRODES) {
      const weight = temporalWeight(name);
      for (let i = 0; i < length; i += 1) {
        const t = i / EEG_SAMPLE_RATE;
        traces[name][i] +=
          weight *
          (18 * Math.sin(2 * Math.PI * 42 * t + electrodeIndex(name)) +
            14 * Math.sin(2 * Math.PI * 67 * t) +
            (rand() * 2 - 1) * 22);
      }
    }
  }

  const channels = EEG_MONTAGE.map(([from, to]) => {
    const samples = new Array<number>(length);
    for (let i = 0; i < length; i += 1) samples[i] = traces[from][i] - traces[to][i];
    return { label: `${from}-${to}`, samples };
  });

  return {
    pattern,
    seed,
    difficulty,
    sampleRate: EEG_SAMPLE_RATE,
    durationSec: EEG_SECONDS,
    channels,
    truth: {
      keyFeatures: EEG_BY_ID[pattern].features,
      posteriorAlpha: pattern === "normal_awake" || pattern === "eye_blink" || pattern === "muscle_artifact",
      focal: pattern === "focal_slowing" || pattern === "focal_spikes",
    },
  };
}

export function chooseEegPattern(
  difficulty: "beginner" | "intermediate" | "advanced",
  seed: number,
  preferred?: EegPatternId | null,
): EegPatternId {
  if (preferred) return preferred;
  return pick(mulberry32(seed >>> 0), EEG_DIFFICULTY_POOL[difficulty]);
}
