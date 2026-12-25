import { DIFFICULTY_POOL, type Difficulty, type RhythmId } from "../rhythms";
import { mulberry32, pick, randRange } from "./rng";

export const SAMPLE_RATE = 500;
export const STRIP_SECONDS = 10;

export interface StripTruth {
  ventricularRateBpm: number | null;
  atrialRateBpm: number | null;
  regular: boolean;
  qrsDurationMs: number | null;
  prMs: number | null;
  rrCv: number | null;
  pWaves: "upright" | "absent" | "flutter" | "fibrillatory" | "retrograde" | "dissociated";
  keyFeatures: string[];
}

export interface GeneratedStrip {
  rhythm: RhythmId;
  seed: number;
  difficulty: Difficulty;
  sampleRate: number;
  durationSec: number;
  samples: number[];
  pTimes: number[];
  qrsTimes: number[];
  truth: StripTruth;
}

interface BeatOptions {
  qrsWidth: number;
  rAmp: number;
  wide: boolean;
  invertedT?: boolean;
  tScale?: number;
}

function addGaussian(
  samples: Float64Array,
  sampleRate: number,
  center: number,
  amplitude: number,
  sigma: number,
) {
  const start = Math.max(0, Math.floor((center - 4.5 * sigma) * sampleRate));
  const end = Math.min(samples.length - 1, Math.ceil((center + 4.5 * sigma) * sampleRate));
  for (let i = start; i <= end; i += 1) {
    const t = i / sampleRate;
    const x = (t - center) / sigma;
    samples[i] += amplitude * Math.exp(-0.5 * x * x);
  }
}

function addPWave(
  samples: Float64Array,
  sampleRate: number,
  time: number,
  amplitude: number,
) {
  addGaussian(samples, sampleRate, time, amplitude, 0.022);
  addGaussian(samples, sampleRate, time + 0.018, amplitude * 0.35, 0.016);
}

function qtFor(rr: number): number {
  return Math.min(0.42, Math.max(0.26, 0.38 * Math.sqrt(Math.max(rr, 0.32))));
}

function addVentricularBeat(
  samples: Float64Array,
  sampleRate: number,
  rTime: number,
  rr: number,
  options: BeatOptions,
) {
  const scale = options.rAmp;
  if (options.wide) {
    const width = options.qrsWidth;
    addGaussian(samples, sampleRate, rTime - width * 0.18, -0.18 * scale, width * 0.16);
    addGaussian(samples, sampleRate, rTime, 1.05 * scale, width * 0.22);
    addGaussian(samples, sampleRate, rTime + width * 0.38, -0.72 * scale, width * 0.2);
    const tAmp = options.invertedT === false ? 0.22 * scale : -0.34 * scale;
    addGaussian(samples, sampleRate, rTime + Math.min(0.3, qtFor(rr) * 0.62), tAmp, 0.05);
    return;
  }

  addGaussian(samples, sampleRate, rTime - 0.018, -0.1 * scale, 0.007);
  addGaussian(samples, sampleRate, rTime, 1.2 * scale, 0.011);
  addGaussian(samples, sampleRate, rTime + 0.026, -0.24 * scale, 0.009);
  addGaussian(
    samples,
    sampleRate,
    rTime + qtFor(rr) * 0.58,
    (options.invertedT ? -0.22 : 0.3) * scale * (options.tScale ?? 1),
    0.04,
  );
}

function coefficientOfVariation(intervals: number[]): number | null {
  if (intervals.length < 2) return null;
  const mean = intervals.reduce((sum, value) => sum + value, 0) / intervals.length;
  if (mean <= 0) return null;
  const variance =
    intervals.reduce((sum, value) => sum + (value - mean) ** 2, 0) / intervals.length;
  return Math.sqrt(variance) / mean;
}

function intervals(times: number[]): number[] {
  const out: number[] = [];
  for (let i = 1; i < times.length; i += 1) out.push(times[i] - times[i - 1]);
  return out;
}

function meanRate(times: number[]): number | null {
  const gaps = intervals(times);
  if (gaps.length === 0) return null;
  const mean = gaps.reduce((sum, value) => sum + value, 0) / gaps.length;
  return mean > 0 ? 60 / mean : null;
}

function addNoise(
  samples: Float64Array,
  sampleRate: number,
  rand: () => number,
  difficulty: Difficulty,
) {
  const noise = difficulty === "beginner" ? 0.006 : difficulty === "intermediate" ? 0.012 : 0.02;
  const wander = difficulty === "beginner" ? 0.015 : difficulty === "intermediate" ? 0.035 : 0.055;
  const wanderHz = randRange(rand, 0.15, 0.33);
  const phase = randRange(rand, 0, Math.PI * 2);
  for (let i = 0; i < samples.length; i += 1) {
    const t = i / sampleRate;
    const baseline = wander * Math.sin(2 * Math.PI * wanderHz * t + phase);
    const grain = (rand() * 2 - 1) * noise;
    samples[i] += baseline + grain;
  }
}

function sinusTimes(rand: () => number, rate: number, jitter: number): number[] {
  const times: number[] = [];
  let t = randRange(rand, 0.28, 0.46);
  while (t < STRIP_SECONDS - 0.22) {
    times.push(t);
    const rr = (60 / rate) * (1 + randRange(rand, -jitter, jitter));
    t += rr;
  }
  return times;
}

function renderSinusFamily(
  samples: Float64Array,
  rand: () => number,
  rate: number,
  pr: number,
  difficulty: Difficulty,
  wide = false,
): { pTimes: number[]; qrsTimes: number[] } {
  const jitter = difficulty === "advanced" ? 0.035 : 0.02;
  const qrsTimes = sinusTimes(rand, rate, jitter);
  const pTimes = qrsTimes.map((qrs) => qrs - pr);
  const rAmp = randRange(rand, 0.95, 1.25);
  const pAmp = randRange(rand, 0.14, 0.2);
  for (let i = 0; i < qrsTimes.length; i += 1) {
    const rr = i === 0 ? 60 / rate : qrsTimes[i] - qrsTimes[i - 1];
    if (pTimes[i] > 0.02) addPWave(samples, SAMPLE_RATE, pTimes[i], pAmp);
    addVentricularBeat(samples, SAMPLE_RATE, qrsTimes[i], rr, {
      qrsWidth: wide ? 0.14 : 0.08,
      rAmp,
      wide,
    });
  }
  return { pTimes: pTimes.filter((time) => time > 0), qrsTimes };
}

function renderAfib(samples: Float64Array, rand: () => number, difficulty: Difficulty) {
  const oscillators = Array.from({ length: 5 }, () => ({
    freq: randRange(rand, 5.2, 8.4),
    amp: randRange(rand, 0.025, 0.055),
    phase: randRange(rand, 0, Math.PI * 2),
  }));
  for (let i = 0; i < samples.length; i += 1) {
    const t = i / SAMPLE_RATE;
    let value = 0;
    for (const osc of oscillators) {
      value += osc.amp * Math.sin(2 * Math.PI * osc.freq * t + osc.phase);
    }
    samples[i] += value;
  }

  const target = difficulty === "beginner" ? randRange(rand, 108, 138) : randRange(rand, 96, 152);
  const qrsTimes: number[] = [];
  let t = randRange(rand, 0.22, 0.4);
  while (t < STRIP_SECONDS - 0.2) {
    qrsTimes.push(t);
    const rr = (60 / target) * randRange(rand, 0.58, 1.48);
    t += Math.max(0.33, rr);
  }
  const rAmp = randRange(rand, 0.9, 1.2);
  for (let i = 0; i < qrsTimes.length; i += 1) {
    const rr = i === 0 ? 0.5 : qrsTimes[i] - qrsTimes[i - 1];
    addVentricularBeat(samples, SAMPLE_RATE, qrsTimes[i], rr, {
      qrsWidth: 0.08,
      rAmp,
      wide: false,
    });
  }
  return { pTimes: [] as number[], qrsTimes };
}

function flutterWave(t: number, period: number, amplitude: number): number {
  const phase = (((t % period) + period) % period) / period;
  const saw = phase < 0.78 ? -phase / 0.78 : -1 + (phase - 0.78) / 0.22;
  return amplitude * saw;
}

function renderFlutter(
  samples: Float64Array,
  rand: () => number,
  difficulty: Difficulty,
): { pTimes: number[]; qrsTimes: number[]; atrialRate: number; ratio: number } {
  const atrialRate = randRange(rand, 286, 318);
  const period = 60 / atrialRate;
  const ratio =
    difficulty === "beginner" ? 4 : difficulty === "intermediate" ? (rand() < 0.55 ? 3 : 2) : 2;
  const amplitude = randRange(rand, 0.24, 0.32);
  for (let i = 0; i < samples.length; i += 1) {
    samples[i] += flutterWave(i / SAMPLE_RATE, period, amplitude);
  }

  const qrsTimes: number[] = [];
  let t = period * randRange(rand, 1.2, 1.8);
  const rr = period * ratio;
  while (t < STRIP_SECONDS - 0.2) {
    qrsTimes.push(t);
    t += rr * (1 + randRange(rand, -0.012, 0.012));
  }
  const rAmp = randRange(rand, 0.95, 1.2);
  for (const qrs of qrsTimes) {
    addVentricularBeat(samples, SAMPLE_RATE, qrs, rr, {
      qrsWidth: 0.085,
      rAmp,
      wide: false,
    });
  }
  return { pTimes: [], qrsTimes, atrialRate, ratio };
}

function renderAvnrt(samples: Float64Array, rand: () => number, difficulty: Difficulty) {
  const rate = difficulty === "beginner" ? randRange(rand, 168, 196) : randRange(rand, 162, 214);
  const qrsTimes = sinusTimes(rand, rate, 0.012);
  const rAmp = randRange(rand, 0.95, 1.2);
  for (let i = 0; i < qrsTimes.length; i += 1) {
    const rr = i === 0 ? 60 / rate : qrsTimes[i] - qrsTimes[i - 1];
    addVentricularBeat(samples, SAMPLE_RATE, qrsTimes[i], rr, {
      qrsWidth: 0.08,
      rAmp,
      wide: false,
      tScale: 0.7,
    });
  }
  return { pTimes: [] as number[], qrsTimes };
}

function renderAvrt(samples: Float64Array, rand: () => number, difficulty: Difficulty) {
  const rate = randRange(rand, 176, 222);
  const qrsTimes = sinusTimes(rand, rate, 0.01);
  const rAmp = randRange(rand, 0.95, 1.18);
  const rp = randRange(rand, 0.09, 0.12);
  const pAmp = difficulty === "advanced" ? -0.16 : -0.24;
  const pTimes: number[] = [];
  for (let i = 0; i < qrsTimes.length; i += 1) {
    const rr = i === 0 ? 60 / rate : qrsTimes[i] - qrsTimes[i - 1];
    addVentricularBeat(samples, SAMPLE_RATE, qrsTimes[i], rr, {
      qrsWidth: 0.08,
      rAmp,
      wide: false,
      tScale: 0.35,
    });
    const pTime = qrsTimes[i] + rp;
    if (pTime < STRIP_SECONDS - 0.05) {
      addGaussian(samples, SAMPLE_RATE, pTime, pAmp, 0.02);
      pTimes.push(pTime);
    }
  }
  return { pTimes, qrsTimes };
}

function renderVt(samples: Float64Array, rand: () => number, difficulty: Difficulty) {
  const rate = randRange(rand, 148, 188);
  const qrsTimes = sinusTimes(rand, rate, 0.015);
  const rAmp = randRange(rand, 1.0, 1.3);
  for (let i = 0; i < qrsTimes.length; i += 1) {
    const rr = i === 0 ? 60 / rate : qrsTimes[i] - qrsTimes[i - 1];
    addVentricularBeat(samples, SAMPLE_RATE, qrsTimes[i], rr, {
      qrsWidth: 0.15,
      rAmp,
      wide: true,
      invertedT: true,
    });
  }

  const pTimes: number[] = [];
  if (difficulty !== "advanced" || rand() < 0.7) {
    const atrialRate = randRange(rand, 72, 92);
    let p = randRange(rand, 0.12, 0.3);
    const pAmp = difficulty === "beginner" ? 0.16 : 0.12;
    while (p < STRIP_SECONDS - 0.05) {
      addPWave(samples, SAMPLE_RATE, p, pAmp);
      pTimes.push(p);
      p += 60 / atrialRate;
    }
  }
  return { pTimes, qrsTimes };
}

function renderVf(samples: Float64Array, rand: () => number) {
  const waves = Array.from({ length: 4 }, () => ({
    freq: randRange(rand, 3.2, 6.8),
    amp: randRange(rand, 0.22, 0.48),
    phase: randRange(rand, 0, Math.PI * 2),
    drift: randRange(rand, 0.15, 0.45),
  }));
  let walk = 0;
  for (let i = 0; i < samples.length; i += 1) {
    const t = i / SAMPLE_RATE;
    walk = walk * 0.96 + (rand() * 2 - 1) * 0.08;
    let value = walk;
    for (const wave of waves) {
      const freq = wave.freq + wave.drift * Math.sin(2 * Math.PI * 0.35 * t + wave.phase);
      value += wave.amp * Math.sin(2 * Math.PI * freq * t + wave.phase);
    }
    if (rand() < 0.012) value += randRange(rand, -0.55, 0.7);
    samples[i] += value;
  }
  return { pTimes: [] as number[], qrsTimes: [] as number[] };
}

function renderMobitzI(samples: Float64Array, rand: () => number, difficulty: Difficulty) {
  const atrialRate = randRange(rand, 70, 84);
  const pp = 60 / atrialRate;
  const group = difficulty === "beginner" ? 4 : rand() < 0.5 ? 4 : 5;
  const prStart = randRange(rand, 0.15, 0.18);
  const prStep = randRange(rand, 0.055, 0.07);
  const pTimes: number[] = [];
  const qrsTimes: number[] = [];
  let p = randRange(rand, 0.18, 0.32);
  let index = 0;
  const rAmp = randRange(rand, 0.95, 1.2);
  const pAmp = randRange(rand, 0.15, 0.2);
  while (p < STRIP_SECONDS - 0.05) {
    pTimes.push(p);
    addPWave(samples, SAMPLE_RATE, p, pAmp);
    const step = index % group;
    if (step < group - 1) {
      const pr = prStart + step * prStep;
      const qrs = p + pr;
      if (qrs < STRIP_SECONDS - 0.12) {
        qrsTimes.push(qrs);
        addVentricularBeat(samples, SAMPLE_RATE, qrs, pp, {
          qrsWidth: 0.08,
          rAmp,
          wide: false,
        });
      }
    }
    p += pp;
    index += 1;
  }
  return { pTimes, qrsTimes, atrialRate };
}

function renderMobitzII(samples: Float64Array, rand: () => number) {
  const atrialRate = randRange(rand, 72, 88);
  const pp = 60 / atrialRate;
  const pr = randRange(rand, 0.16, 0.19);
  const pTimes: number[] = [];
  const qrsTimes: number[] = [];
  let p = randRange(rand, 0.16, 0.28);
  let index = 0;
  const rAmp = randRange(rand, 0.9, 1.15);
  while (p < STRIP_SECONDS - 0.05) {
    pTimes.push(p);
    addPWave(samples, SAMPLE_RATE, p, 0.16);
    const dropped = index % 3 === 2;
    if (!dropped) {
      const qrs = p + pr;
      if (qrs < STRIP_SECONDS - 0.12) {
        qrsTimes.push(qrs);
        addVentricularBeat(samples, SAMPLE_RATE, qrs, pp, {
          qrsWidth: 0.14,
          rAmp,
          wide: true,
          invertedT: false,
        });
      }
    }
    p += pp;
    index += 1;
  }
  return { pTimes, qrsTimes, atrialRate, prMs: pr * 1000 };
}

function renderCompleteBlock(samples: Float64Array, rand: () => number, difficulty: Difficulty) {
  const atrialRate = randRange(rand, 78, 100);
  const ventricularEscape = difficulty === "beginner" || rand() < 0.55;
  const ventricularRate = ventricularEscape ? randRange(rand, 32, 40) : randRange(rand, 42, 54);
  const pTimes: number[] = [];
  const qrsTimes: number[] = [];
  let p = randRange(rand, 0.1, 0.28);
  while (p < STRIP_SECONDS - 0.04) {
    pTimes.push(p);
    addPWave(samples, SAMPLE_RATE, p, 0.17);
    p += 60 / atrialRate;
  }
  let q = randRange(rand, 0.35, 0.7);
  const rAmp = randRange(rand, 0.9, 1.15);
  while (q < STRIP_SECONDS - 0.18) {
    qrsTimes.push(q);
    addVentricularBeat(samples, SAMPLE_RATE, q, 60 / ventricularRate, {
      qrsWidth: ventricularEscape ? 0.15 : 0.085,
      rAmp,
      wide: ventricularEscape,
      invertedT: ventricularEscape,
    });
    q += (60 / ventricularRate) * (1 + randRange(rand, -0.015, 0.015));
  }
  return { pTimes, qrsTimes, atrialRate, ventricularEscape };
}

function buildTruth(
  rhythm: RhythmId,
  pTimes: number[],
  qrsTimes: number[],
  extras: Partial<StripTruth> & { keyFeatures: string[] },
): StripTruth {
  const rr = intervals(qrsTimes);
  return {
    ventricularRateBpm: extras.ventricularRateBpm ?? meanRate(qrsTimes),
    atrialRateBpm: extras.atrialRateBpm ?? (pTimes.length > 1 ? meanRate(pTimes) : null),
    regular: extras.regular ?? ((coefficientOfVariation(rr) ?? 0) < 0.08),
    qrsDurationMs: extras.qrsDurationMs ?? null,
    prMs: extras.prMs ?? null,
    rrCv: coefficientOfVariation(rr),
    pWaves: extras.pWaves ?? "upright",
    keyFeatures: extras.keyFeatures,
  };
}

export function generateStrip(
  rhythm: RhythmId,
  difficulty: Difficulty,
  seed: number,
): GeneratedStrip {
  const rand = mulberry32(seed >>> 0);
  const samples = new Float64Array(SAMPLE_RATE * STRIP_SECONDS);
  let pTimes: number[] = [];
  let qrsTimes: number[] = [];
  let truth: StripTruth;

  if (rhythm === "nsr" || rhythm === "sinus_brady" || rhythm === "sinus_tach" || rhythm === "avb1") {
    const rate =
      rhythm === "nsr"
        ? randRange(rand, 64, 92)
        : rhythm === "sinus_brady"
          ? randRange(rand, 42, 56)
          : rhythm === "sinus_tach"
            ? randRange(rand, 112, 146)
            : randRange(rand, 62, 88);
    const pr = rhythm === "avb1" ? randRange(rand, 0.24, 0.34) : randRange(rand, 0.14, 0.18);
    ({ pTimes, qrsTimes } = renderSinusFamily(samples, rand, rate, pr, difficulty));
    truth = buildTruth(rhythm, pTimes, qrsTimes, {
      prMs: pr * 1000,
      qrsDurationMs: 86,
      regular: true,
      pWaves: "upright",
      keyFeatures:
        rhythm === "avb1"
          ? ["PR interval longer than 200 ms", "Every P wave conducts", "Regular sinus P waves"]
          : ["Upright P wave before every QRS", "Regular R-R intervals", "Narrow QRS"],
    });
  } else if (rhythm === "afib") {
    ({ pTimes, qrsTimes } = renderAfib(samples, rand, difficulty));
    truth = buildTruth(rhythm, pTimes, qrsTimes, {
      atrialRateBpm: null,
      regular: false,
      qrsDurationMs: 88,
      prMs: null,
      pWaves: "fibrillatory",
      keyFeatures: ["Irregularly irregular R-R intervals", "No discrete P waves", "Fibrillatory baseline"],
    });
  } else if (rhythm === "aflutter") {
    const flutter = renderFlutter(samples, rand, difficulty);
    pTimes = flutter.pTimes;
    qrsTimes = flutter.qrsTimes;
    truth = buildTruth(rhythm, pTimes, qrsTimes, {
      atrialRateBpm: flutter.atrialRate,
      regular: true,
      qrsDurationMs: 88,
      prMs: null,
      pWaves: "flutter",
      keyFeatures: [
        "Sawtooth flutter waves",
        `Atrial rate about ${Math.round(flutter.atrialRate)}/min`,
        `${flutter.ratio}:1 AV conduction`,
      ],
    });
  } else if (rhythm === "avnrt") {
    ({ pTimes, qrsTimes } = renderAvnrt(samples, rand, difficulty));
    truth = buildTruth(rhythm, pTimes, qrsTimes, {
      regular: true,
      qrsDurationMs: 84,
      pWaves: "absent",
      keyFeatures: ["Regular narrow-complex tachycardia", "No visible P waves", "Rate usually above 160/min"],
    });
  } else if (rhythm === "avrt") {
    ({ pTimes, qrsTimes } = renderAvrt(samples, rand, difficulty));
    truth = buildTruth(rhythm, pTimes, qrsTimes, {
      regular: true,
      qrsDurationMs: 84,
      pWaves: "retrograde",
      keyFeatures: ["Regular tachycardia", "Retrograde P waves after the QRS", "Short RP interval"],
    });
  } else if (rhythm === "vt") {
    ({ pTimes, qrsTimes } = renderVt(samples, rand, difficulty));
    truth = buildTruth(rhythm, pTimes, qrsTimes, {
      atrialRateBpm: pTimes.length > 1 ? meanRate(pTimes) : null,
      regular: true,
      qrsDurationMs: 150,
      pWaves: pTimes.length > 0 ? "dissociated" : "absent",
      keyFeatures: ["Wide QRS complexes", "Regular ventricular tachycardia", "P waves may march independently"],
    });
  } else if (rhythm === "vf") {
    ({ pTimes, qrsTimes } = renderVf(samples, rand));
    truth = buildTruth(rhythm, pTimes, qrsTimes, {
      ventricularRateBpm: null,
      atrialRateBpm: null,
      regular: false,
      qrsDurationMs: null,
      pWaves: "absent",
      keyFeatures: ["No organized QRS complexes", "Chaotic irregular waveform", "No reliable rate"],
    });
  } else if (rhythm === "mobitz1") {
    const mobitz = renderMobitzI(samples, rand, difficulty);
    pTimes = mobitz.pTimes;
    qrsTimes = mobitz.qrsTimes;
    truth = buildTruth(rhythm, pTimes, qrsTimes, {
      atrialRateBpm: mobitz.atrialRate,
      regular: false,
      qrsDurationMs: 86,
      prMs: null,
      pWaves: "upright",
      keyFeatures: ["PR interval lengthens", "Intermittent nonconducted P waves", "Grouped beating"],
    });
  } else if (rhythm === "mobitz2") {
    const mobitz = renderMobitzII(samples, rand);
    pTimes = mobitz.pTimes;
    qrsTimes = mobitz.qrsTimes;
    truth = buildTruth(rhythm, pTimes, qrsTimes, {
      atrialRateBpm: mobitz.atrialRate,
      regular: false,
      qrsDurationMs: 140,
      prMs: mobitz.prMs,
      pWaves: "upright",
      keyFeatures: ["Constant PR interval", "Sudden dropped QRS complexes", "Often a wide QRS"],
    });
  } else {
    const block = renderCompleteBlock(samples, rand, difficulty);
    pTimes = block.pTimes;
    qrsTimes = block.qrsTimes;
    truth = buildTruth(rhythm, pTimes, qrsTimes, {
      atrialRateBpm: block.atrialRate,
      regular: true,
      qrsDurationMs: block.ventricularEscape ? 150 : 88,
      prMs: null,
      pWaves: "dissociated",
      keyFeatures: [
        "P waves unrelated to QRS complexes",
        "Atrial rate faster than the escape rhythm",
        block.ventricularEscape ? "Wide, slow ventricular escape" : "Narrow junctional escape",
      ],
    });
  }

  addNoise(samples, SAMPLE_RATE, rand, difficulty);

  return {
    rhythm,
    seed,
    difficulty,
    sampleRate: SAMPLE_RATE,
    durationSec: STRIP_SECONDS,
    samples: Array.from(samples),
    pTimes,
    qrsTimes,
    truth,
  };
}

export function chooseRhythm(
  difficulty: Difficulty,
  seed: number,
  preferred?: RhythmId | null,
): RhythmId {
  if (preferred) return preferred;
  const rand = mulberry32(seed >>> 0);
  return pick(rand, DIFFICULTY_POOL[difficulty]);
}

export function randomSeed(): number {
  return (Math.floor(Math.random() * 0xffffffff) ^ Date.now()) >>> 0;
}
