import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { generateStrip } from "../src/lib/ecg/generate";
import { generateEeg } from "../src/lib/eeg/generate";
import { EEG_BY_ID, EEG_PATTERNS } from "../src/lib/eeg/patterns";
import { DIFFICULTY_POOL, RHYTHMS, type Difficulty } from "../src/lib/rhythms";
import { EEG_DIFFICULTY_POOL } from "../src/lib/eeg/patterns";

const CASES_PER_PATTERN = 8;
const BANK_VERSION = 1;
const GENERATOR_VERSION = 1;

function seedFor(id: string): number {
  const hash = createHash("sha256").update(id).digest();
  return hash.readUInt32BE(0);
}

function difficultyFor(index: number, patternId: string, modality: "ekg" | "eeg"): Difficulty {
  const order: Difficulty[] = ["beginner", "beginner", "intermediate", "intermediate", "advanced", "advanced", "beginner", "intermediate"];
  const wanted = order[index] ?? "intermediate";
  const pool = modality === "ekg" ? DIFFICULTY_POOL : EEG_DIFFICULTY_POOL;
  if (pool[wanted].includes(patternId as never)) return wanted;
  if (pool.intermediate.includes(patternId as never)) return "intermediate";
  return "advanced";
}

function round(value: number, digits: number): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

mkdirSync("data/case-bank/signals", { recursive: true });

const cases = [];

for (const rhythm of RHYTHMS) {
  for (let index = 0; index < CASES_PER_PATTERN; index += 1) {
    const id = `ekg-${rhythm.id}-${String(index + 1).padStart(2, "0")}`;
    const difficulty = difficultyFor(index, rhythm.id, "ekg");
    const seed = seedFor(id);
    const strip = generateStrip(rhythm.id, difficulty, seed);
    const signal = {
      kind: "ekg",
      sampleRate: strip.sampleRate,
      durationSec: strip.durationSec,
      samples: strip.samples.map((value) => round(value, 4)),
      pTimes: strip.pTimes.map((value) => round(value, 3)),
      qrsTimes: strip.qrsTimes.map((value) => round(value, 3)),
      truth: strip.truth,
    };
    const signalText = JSON.stringify(signal);
    writeFileSync(`data/case-bank/signals/${id}.json`, signalText);
    cases.push({
      id,
      modality: "ekg",
      patternId: rhythm.id,
      patternName: rhythm.name,
      difficulty,
      seed,
      version: 1,
      generatorVersion: GENERATOR_VERSION,
      signalFile: `signals/${id}.json`,
      signalHash: createHash("sha256").update(signalText).digest("hex"),
      answerKey: rhythm.id,
      answerName: rhythm.name,
      keyFindings: strip.truth.keyFeatures.length > 0 ? strip.truth.keyFeatures : rhythm.features,
      teachingNote: rhythm.teaching,
      pitfall: rhythm.pitfalls,
    });
  }
}

for (const pattern of EEG_PATTERNS) {
  for (let index = 0; index < CASES_PER_PATTERN; index += 1) {
    const id = `eeg-${pattern.id}-${String(index + 1).padStart(2, "0")}`;
    const difficulty = difficultyFor(index, pattern.id, "eeg");
    const seed = seedFor(id);
    const record = generateEeg(pattern.id, difficulty, seed);
    const signal = {
      kind: "eeg",
      sampleRate: record.sampleRate,
      durationSec: record.durationSec,
      channels: record.channels.map((channel) => ({
        label: channel.label,
        samples: channel.samples.map((value) => round(value, 1)),
      })),
      truth: record.truth,
    };
    const signalText = JSON.stringify(signal);
    writeFileSync(`data/case-bank/signals/${id}.json`, signalText);
    const info = EEG_BY_ID[pattern.id];
    cases.push({
      id,
      modality: "eeg",
      patternId: pattern.id,
      patternName: pattern.name,
      difficulty,
      seed,
      version: 1,
      generatorVersion: GENERATOR_VERSION,
      signalFile: `signals/${id}.json`,
      signalHash: createHash("sha256").update(signalText).digest("hex"),
      answerKey: pattern.id,
      answerName: pattern.name,
      keyFindings: info.features,
      teachingNote: info.teaching,
      pitfall: info.pitfalls,
    });
  }
}

writeFileSync(
  "data/case-bank/manifest.json",
  JSON.stringify({ bankVersion: BANK_VERSION, generatorVersion: GENERATOR_VERSION, casesPerPattern: CASES_PER_PATTERN, cases }, null, 2),
);

console.log(`wrote ${cases.length} cases`);
