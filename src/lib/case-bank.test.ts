import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { EEG_PATTERNS } from "./eeg/patterns";
import { RHYTHMS } from "./rhythms";

describe("case bank", () => {
  it("stores 8 fixed cases for every EKG rhythm and EEG pattern", () => {
    const manifest = JSON.parse(readFileSync("data/case-bank/manifest.json", "utf8")) as {
      cases: Array<{ modality: string; patternId: string; signalHash: string }>;
    };
    expect(manifest.cases).toHaveLength((RHYTHMS.length + EEG_PATTERNS.length) * 8);
    for (const rhythm of RHYTHMS) {
      expect(manifest.cases.filter((entry) => entry.modality === "ekg" && entry.patternId === rhythm.id)).toHaveLength(8);
    }
    for (const pattern of EEG_PATTERNS) {
      expect(manifest.cases.filter((entry) => entry.modality === "eeg" && entry.patternId === pattern.id)).toHaveLength(8);
    }
    expect(manifest.cases.every((entry) => entry.signalHash.length === 64)).toBe(true);
  });
});
