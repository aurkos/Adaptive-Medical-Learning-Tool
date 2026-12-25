import { describe, expect, it } from "vitest";
import { RHYTHMS, type Difficulty, type RhythmId } from "../rhythms";
import { cv, findPeaks, intervals, mean, windowMax, windowMean, windowMin } from "./analyze";
import { generateStrip } from "./generate";

const DIFFICULTIES: Difficulty[] = ["beginner", "intermediate", "advanced"];
const SEEDS = [11, 42, 99, 1234, 8080];

function peaksFor(rhythm: RhythmId, difficulty: Difficulty, seed: number) {
  const strip = generateStrip(rhythm, difficulty, seed);
  const refractory = rhythm === "vt" || rhythm === "avnrt" || rhythm === "avrt" ? 0.18 : 0.24;
  const peaks = findPeaks(strip.samples, strip.sampleRate, {
    threshold: rhythm === "vf" ? 0.35 : 0.5,
    refractorySec: refractory,
  });
  return { strip, peaks };
}

describe("rhythm generator", () => {
  it("generates every listed rhythm with samples and a stable seed", () => {
    for (const rhythm of RHYTHMS) {
      const a = generateStrip(rhythm.id, "beginner", 7);
      const b = generateStrip(rhythm.id, "beginner", 7);
      expect(a.samples).toHaveLength(5000);
      expect(a.samples).toEqual(b.samples);
      expect(a.rhythm).toBe(rhythm.id);
    }
  });

  it("changes the tracing when the seed changes", () => {
    const a = generateStrip("nsr", "intermediate", 1);
    const b = generateStrip("nsr", "intermediate", 2);
    expect(a.samples).not.toEqual(b.samples);
  });

  it("shows sinus bradycardia under 60/min with P waves before QRS complexes", () => {
    for (const seed of SEEDS) {
      const { strip, peaks } = peaksFor("sinus_brady", "beginner", seed);
      const rate = 60 / mean(intervals(peaks));
      expect(peaks.length).toBeGreaterThan(5);
      expect(rate).toBeLessThan(60);
      expect(cv(intervals(peaks))).toBeLessThan(0.08);
      const pBefore = strip.qrsTimes.filter((qrs) => windowMax(strip.samples, strip.sampleRate, qrs - 0.22, qrs - 0.08) > 0.08);
      expect(pBefore.length).toBeGreaterThan(strip.qrsTimes.length - 2);
    }
  });

  it("shows sinus tachycardia over 100/min with regular narrow beats", () => {
    for (const seed of SEEDS) {
      const { peaks } = peaksFor("sinus_tach", "beginner", seed);
      const rate = 60 / mean(intervals(peaks));
      expect(rate).toBeGreaterThan(100);
      expect(rate).toBeLessThan(160);
      expect(cv(intervals(peaks))).toBeLessThan(0.08);
    }
  });

  it("keeps normal sinus rhythm between 60 and 100/min", () => {
    for (const seed of SEEDS) {
      const { peaks } = peaksFor("nsr", "beginner", seed);
      const rate = 60 / mean(intervals(peaks));
      expect(rate).toBeGreaterThanOrEqual(60);
      expect(rate).toBeLessThanOrEqual(100);
    }
  });

  it("makes atrial fibrillation irregularly irregular without organized P waves", () => {
    for (const seed of SEEDS) {
      const { strip, peaks } = peaksFor("afib", "beginner", seed);
      expect(peaks.length).toBeGreaterThan(8);
      expect(cv(intervals(peaks))).toBeGreaterThan(0.12);
      expect(strip.truth.pWaves).toBe("fibrillatory");
      expect(strip.pTimes).toHaveLength(0);
      const qrs = strip.qrsTimes[4];
      const next = strip.qrsTimes[5];
      if (next - qrs > 0.42) {
        const start = qrs + 0.32;
        const end = next - 0.06;
        let crossings = 0;
        let prev = windowMean(strip.samples, strip.sampleRate, start, start + 0.01);
        for (let t = start + 0.01; t < end; t += 0.01) {
          const value = windowMean(strip.samples, strip.sampleRate, t, t + 0.01);
          if ((prev < 0 && value >= 0) || (prev >= 0 && value < 0)) crossings += 1;
          prev = value;
        }
        expect(crossings).toBeGreaterThan(1);
      }
    }
  });

  it("draws flutter waves and regular conduction", () => {
    const { strip, peaks } = peaksFor("aflutter", "beginner", 42);
    expect(cv(intervals(peaks))).toBeLessThan(0.08);
    const qrs = strip.qrsTimes[2];
    const next = strip.qrsTimes[3];
    const start = qrs + 0.38;
    const end = next - 0.1;
    expect(end).toBeGreaterThan(start + 0.15);
    const low = windowMin(strip.samples, strip.sampleRate, start, end);
    const high = windowMax(strip.samples, strip.sampleRate, start, end);
    expect(high - low).toBeGreaterThan(0.16);
    expect(strip.truth.atrialRateBpm ?? 0).toBeGreaterThan(270);

    for (const difficulty of DIFFICULTIES) {
      const other = generateStrip("aflutter", difficulty, 99);
      expect(cv(intervals(other.qrsTimes))).toBeLessThan(0.06);
      expect(other.truth.atrialRateBpm ?? 0).toBeGreaterThan(270);
    }
  });

  it("makes AVNRT a fast regular narrow tachycardia", () => {
    for (const seed of SEEDS) {
      const { strip, peaks } = peaksFor("avnrt", "beginner", seed);
      const rate = 60 / mean(intervals(peaks));
      expect(rate).toBeGreaterThan(155);
      expect(cv(intervals(peaks))).toBeLessThan(0.06);
      expect(strip.truth.qrsDurationMs ?? 999).toBeLessThan(120);
    }
  });

  it("places retrograde P waves after the QRS in AVRT", () => {
    for (const seed of SEEDS) {
      const strip = generateStrip("avrt", "beginner", seed);
      expect(strip.pTimes.length).toBeGreaterThan(8);
      const visible = strip.qrsTimes.filter((qrs) => {
        const after = windowMin(strip.samples, strip.sampleRate, qrs + 0.08, qrs + 0.16);
        return after < -0.08;
      });
      expect(visible.length).toBeGreaterThan(strip.qrsTimes.length * 0.6);
    }
  });

  it("makes ventricular tachycardia wide and regular", () => {
    for (const seed of SEEDS) {
      const strip = generateStrip("vt", "beginner", seed);
      const peaks = findPeaks(strip.samples, strip.sampleRate, { threshold: 0.45, refractorySec: 0.2 });
      const rate = 60 / mean(intervals(peaks));
      expect(rate).toBeGreaterThan(135);
      expect(cv(intervals(peaks))).toBeLessThan(0.08);
      const qrs = strip.qrsTimes[3];
      const widthEnergy =
        Math.abs(windowMean(strip.samples, strip.sampleRate, qrs - 0.06, qrs - 0.03)) +
        Math.abs(windowMean(strip.samples, strip.sampleRate, qrs + 0.04, qrs + 0.08));
      expect(widthEnergy).toBeGreaterThan(0.15);
      expect(strip.truth.qrsDurationMs ?? 0).toBeGreaterThanOrEqual(120);
    }
  });

  it("makes ventricular fibrillation chaotic without a regular QRS train", () => {
    for (const seed of SEEDS) {
      const strip = generateStrip("vf", "beginner", seed);
      const peaks = findPeaks(strip.samples, strip.sampleRate, { threshold: 0.55, refractorySec: 0.18 });
      expect(strip.qrsTimes).toHaveLength(0);
      if (peaks.length >= 4) {
        expect(cv(intervals(peaks))).toBeGreaterThan(0.12);
      }
      const span = windowMax(strip.samples, strip.sampleRate, 1, 4) - windowMin(strip.samples, strip.sampleRate, 1, 4);
      expect(span).toBeGreaterThan(0.6);
    }
  });

  it("lengthens the PR interval in first-degree AV block", () => {
    for (const seed of SEEDS) {
      const strip = generateStrip("avb1", "beginner", seed);
      expect(strip.truth.prMs ?? 0).toBeGreaterThan(200);
      const qrs = strip.qrsTimes[2];
      const pr = strip.truth.prMs! / 1000;
      const pPeak = windowMax(strip.samples, strip.sampleRate, qrs - pr - 0.04, qrs - pr + 0.04);
      expect(pPeak).toBeGreaterThan(0.08);
    }
  });

  it("drops QRS complexes after lengthening PR intervals in Mobitz I", () => {
    const strip = generateStrip("mobitz1", "beginner", 42);
    expect(strip.pTimes.length).toBeGreaterThan(strip.qrsTimes.length + 1);
    expect(strip.qrsTimes.length).toBeGreaterThan(4);
    const conductedGaps = intervals(strip.qrsTimes);
    expect(Math.max(...conductedGaps)).toBeGreaterThan(mean(conductedGaps) * 1.25);
  });

  it("drops QRS complexes with a constant PR in Mobitz II", () => {
    const strip = generateStrip("mobitz2", "intermediate", 42);
    expect(strip.pTimes.length).toBeGreaterThan(strip.qrsTimes.length);
    const prs = strip.qrsTimes.map((qrs) => {
      const preceding = [...strip.pTimes].reverse().find((p) => p < qrs - 0.08);
      return preceding == null ? null : qrs - preceding;
    }).filter((value): value is number => value != null);
    expect(cv(prs)).toBeLessThan(0.08);
    expect(mean(prs)).toBeGreaterThan(0.14);
    expect(mean(prs)).toBeLessThan(0.22);
  });

  it("dissociates P waves from a slower escape rhythm in complete heart block", () => {
    for (const seed of SEEDS) {
      const strip = generateStrip("avb3", "beginner", seed);
      const atrial = strip.truth.atrialRateBpm ?? 0;
      const ventricular = strip.truth.ventricularRateBpm ?? 0;
      expect(atrial).toBeGreaterThan(ventricular + 20);
      expect(ventricular).toBeLessThan(60);
      expect(strip.pTimes.length).toBeGreaterThan(strip.qrsTimes.length);
    }
  });
});
