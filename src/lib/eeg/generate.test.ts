import { describe, expect, it } from "vitest";
import { generateEeg } from "./generate";
import { EEG_PATTERNS, type EegPatternId } from "./patterns";

function channel(record: ReturnType<typeof generateEeg>, label: string): number[] {
  const found = record.channels.find((entry) => entry.label === label);
  if (!found) throw new Error(`missing ${label}`);
  return found.samples;
}

function bandEnergy(samples: number[], sampleRate: number, low: number, high: number): number {
  let energy = 0;
  const n = Math.min(samples.length, sampleRate * 8);
  for (let k = 1; k < n / 2; k += 1) {
    const freq = (k * sampleRate) / n;
    if (freq < low || freq > high) continue;
    let re = 0;
    let im = 0;
    for (let i = 0; i < n; i += 1) {
      const angle = (2 * Math.PI * k * i) / n;
      re += samples[i] * Math.cos(angle);
      im -= samples[i] * Math.sin(angle);
    }
    energy += re * re + im * im;
  }
  return energy;
}

function peakAbs(samples: number[], seconds: number, sampleRate: number): number {
  const count = Math.min(samples.length, Math.floor(seconds * sampleRate));
  let peak = 0;
  for (let i = 0; i < count; i += 1) peak = Math.max(peak, Math.abs(samples[i]));
  return peak;
}

function flatFraction(samples: number[], sampleRate: number): number {
  const window = Math.floor(sampleRate * 0.4);
  let flat = 0;
  let windows = 0;
  for (let start = 0; start + window < samples.length; start += window) {
    windows += 1;
    let peak = 0;
    for (let i = start; i < start + window; i += 1) peak = Math.max(peak, Math.abs(samples[i]));
    if (peak < 8) flat += 1;
  }
  return flat / windows;
}

describe("EEG generator", () => {
  it("generates every pattern on the bipolar montage with a stable seed", () => {
    for (const pattern of EEG_PATTERNS) {
      const a = generateEeg(pattern.id, "beginner", 7);
      const b = generateEeg(pattern.id, "beginner", 7);
      expect(a.channels).toHaveLength(16);
      expect(a.channels[0].samples).toHaveLength(250 * 30);
      expect(a.channels[0].samples).toEqual(b.channels[0].samples);
      expect(a.channels.map((entry) => entry.label)).toContain("Fp1-F7");
      expect(a.channels.map((entry) => entry.label)).toContain("P4-O2");
    }
  });

  it("puts more alpha-band energy in posterior channels on a normal awake record", () => {
    const record = generateEeg("normal_awake", "beginner", 21);
    const posterior = bandEnergy(channel(record, "P3-O1"), record.sampleRate, 8, 12);
    const anterior = bandEnergy(channel(record, "Fp1-F3"), record.sampleRate, 8, 12);
    expect(posterior).toBeGreaterThan(anterior * 1.4);
  });

  it("makes eye blinks larger in frontal channels than posterior channels", () => {
    const record = generateEeg("eye_blink", "beginner", 21);
    expect(peakAbs(channel(record, "Fp1-F7"), 10, record.sampleRate)).toBeGreaterThan(
      peakAbs(channel(record, "P3-O1"), 10, record.sampleRate) * 1.3,
    );
  });

  it("alternates bursts and suppression", () => {
    const record = generateEeg("burst_suppression", "beginner", 21);
    expect(flatFraction(channel(record, "C3-P3"), record.sampleRate)).toBeGreaterThan(0.35);
    expect(peakAbs(channel(record, "C3-P3"), 30, record.sampleRate)).toBeGreaterThan(20);
  });

  it("repeats generalized spike-and-wave near 3 Hz", () => {
    const record = generateEeg("spike_wave_3hz", "beginner", 21);
    const samples = channel(record, "Fp1-F3");
    const peaks: number[] = [];
    for (let i = 2; i < record.sampleRate * 6; i += 1) {
      if (samples[i] > 18 && samples[i] >= samples[i - 1] && samples[i] > samples[i + 1]) {
        const time = i / record.sampleRate;
        if (peaks.length === 0 || time - peaks[peaks.length - 1] > 0.2) peaks.push(time);
      }
    }
    expect(peaks.length).toBeGreaterThan(12);
    const gaps = peaks.slice(1).map((time, index) => time - peaks[index]);
    const mean = gaps.reduce((sum, gap) => sum + gap, 0) / gaps.length;
    expect(mean).toBeGreaterThan(0.28);
    expect(mean).toBeLessThan(0.4);
  });

  it("changes the tracing when the seed changes", () => {
    const a = generateEeg("muscle_artifact", "intermediate", 1);
    const b = generateEeg("muscle_artifact", "intermediate", 2);
    expect(a.channels[0].samples).not.toEqual(b.channels[0].samples);
  });

  it("shows generalized slowing on both frontal chains", () => {
    const record = generateEeg("generalized_slowing", "beginner", 21);
    const left = bandEnergy(channel(record, "Fp1-F3"), record.sampleRate, 3, 5);
    const right = bandEnergy(channel(record, "Fp2-F4"), record.sampleRate, 3, 5);
    expect(left).toBeGreaterThan(0);
    expect(right).toBeGreaterThan(left * 0.6);
    expect(left).toBeGreaterThan(right * 0.6);
  });

  it("keeps focal slowing stronger on the left temporal chain", () => {
    const record = generateEeg("focal_slowing", "intermediate", 33);
    const left = bandEnergy(channel(record, "T3-T5"), record.sampleRate, 1.5, 3.5);
    const right = bandEnergy(channel(record, "T4-T6"), record.sampleRate, 1.5, 3.5);
    expect(left).toBeGreaterThan(right * 1.5);
  });
});

export type { EegPatternId };
