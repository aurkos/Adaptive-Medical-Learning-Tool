import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { sql } from "./db";
import type { GeneratedStrip } from "./ecg/generate";
import type { GeneratedEeg } from "./eeg/generate";
import type { EegPatternId } from "./eeg/patterns";
import type { Difficulty, RhythmId } from "./rhythms";
import type { ModalityId, PracticeCase } from "./modalities";
import { contentEditResetsReview, learnerMaySeeCase, type ReviewStatus } from "./review-rules";

export interface BankCaseMeta {
  id: string;
  modality: ModalityId;
  patternId: string;
  patternName: string;
  difficulty: Difficulty;
  seed: number;
  version: number;
  generatorVersion: number;
  signalFile: string;
  signalHash: string;
  answerKey: string;
  answerName: string;
  keyFindings: string[];
  teachingNote: string;
  pitfall: string;
}

export interface CaseRecord {
  id: string;
  modality: ModalityId;
  patternId: string;
  patternName: string;
  difficulty: Difficulty;
  version: number;
  status: ReviewStatus;
  signalHash: string;
  answerKey: string;
  answerName: string;
  keyFindings: string[];
  teachingNote: string;
  pitfall: string;
  physicianName: string | null;
  physicianCredentials: string | null;
  explanationText: string | null;
  explanationVideoUrl: string | null;
  hasExplanationFile: boolean;
}

interface Manifest {
  bankVersion: number;
  cases: BankCaseMeta[];
}

const bankDir = path.join(process.cwd(), "data/case-bank");
const cache = globalThis as unknown as { caseBankSync?: Promise<void>; caseManifest?: Manifest };

export function hashText(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

export async function loadManifest(): Promise<Manifest> {
  if (!cache.caseManifest) {
    const raw = await readFile(path.join(bankDir, "manifest.json"), "utf8");
    cache.caseManifest = JSON.parse(raw) as Manifest;
  }
  return cache.caseManifest;
}

export async function loadSignal(caseId: string): Promise<GeneratedStrip | GeneratedEeg> {
  const manifest = await loadManifest();
  const meta = manifest.cases.find((entry) => entry.id === caseId);
  if (!meta) throw new Error("Unknown case");
  const raw = await readFile(path.join(bankDir, meta.signalFile), "utf8");
  const signal = JSON.parse(raw) as Record<string, unknown>;
  if (meta.modality === "ekg") {
    return {
      rhythm: meta.patternId as RhythmId,
      seed: meta.seed,
      difficulty: meta.difficulty,
      sampleRate: Number(signal.sampleRate),
      durationSec: Number(signal.durationSec),
      samples: signal.samples as number[],
      pTimes: signal.pTimes as number[],
      qrsTimes: signal.qrsTimes as number[],
      truth: signal.truth as GeneratedStrip["truth"],
    };
  }
  return {
    pattern: meta.patternId as EegPatternId,
    seed: meta.seed,
    difficulty: meta.difficulty,
    sampleRate: Number(signal.sampleRate),
    durationSec: Number(signal.durationSec),
    channels: signal.channels as GeneratedEeg["channels"],
    truth: (signal.truth as GeneratedEeg["truth"]) ?? {
      keyFeatures: meta.keyFindings,
      posteriorAlpha: false,
      focal: false,
    },
  };
}

export async function practiceFromRecord(record: CaseRecord): Promise<PracticeCase> {
  const signal = await loadSignal(record.id);
  if (record.modality === "ekg") {
    return {
      modality: "ekg",
      itemId: record.patternId as RhythmId,
      seed: 0,
      difficulty: record.difficulty,
      strip: signal as GeneratedStrip,
    };
  }
  return {
    modality: "eeg",
    itemId: record.patternId as EegPatternId,
    seed: 0,
    difficulty: record.difficulty,
    record: signal as GeneratedEeg,
  };
}

export async function logReview(actor: string, action: string, caseId: string | null, detail: string): Promise<void> {
  await sql("insert into review_log (actor, action, case_id, detail) values ($1, $2, $3, $4)", [
    actor,
    action,
    caseId,
    detail,
  ]);
}

export async function ensureCaseBank(): Promise<void> {
  cache.caseBankSync ??= syncCaseBank().catch((error: unknown) => {
    cache.caseBankSync = undefined;
    throw error;
  });
  await cache.caseBankSync;
}

async function syncCaseBank(): Promise<void> {
  const manifest = await loadManifest();
  for (const entry of manifest.cases) {
    const existing = await sql<{
      id: string;
      version: number;
      signal_hash: string;
      answer_key: string;
    }>("select id, version, signal_hash, answer_key from case_records where id = $1", [entry.id]);

    if (existing.length === 0) {
      await sql(
        `insert into case_records (
          id, modality, pattern_id, pattern_name, difficulty, version, status, signal_hash,
          answer_key, answer_name, key_findings, teaching_note, pitfall
        ) values ($1,$2,$3,$4,$5,$6,'draft',$7,$8,$9,$10::jsonb,$11,$12)`,
        [
          entry.id,
          entry.modality,
          entry.patternId,
          entry.patternName,
          entry.difficulty,
          entry.version,
          entry.signalHash,
          entry.answerKey,
          entry.answerName,
          JSON.stringify(entry.keyFindings),
          entry.teachingNote,
          entry.pitfall,
        ],
      );
      continue;
    }

    const row = existing[0];
    if (
      contentEditResetsReview({
        previousSignalHash: row.signal_hash,
        nextSignalHash: entry.signalHash,
        previousAnswerKey: row.answer_key,
        nextAnswerKey: entry.answerKey,
      })
    ) {
      await sql(
        `update case_records set
          version = $2, status = 'draft', signal_hash = $3, answer_key = $4, answer_name = $5,
          key_findings = $6::jsonb, updated_at = now()
         where id = $1`,
        [
          entry.id,
          row.version + 1,
          entry.signalHash,
          entry.answerKey,
          entry.answerName,
          JSON.stringify(entry.keyFindings),
        ],
      );
      await logReview("system", "reset_to_draft", entry.id, "Signal or answer key changed");
    }
  }
}

export async function getSetting(key: string, fallback: string): Promise<string> {
  const rows = await sql<{ value: string }>("select value from app_settings where key = $1", [key]);
  return rows[0]?.value ?? fallback;
}

export async function setSetting(key: string, value: string): Promise<void> {
  await sql(
    `insert into app_settings (key, value) values ($1, $2)
     on conflict (key) do update set value = excluded.value`,
    [key, value],
  );
}

function parseFindings(value: unknown): string[] {
  if (Array.isArray(value)) return value.map(String);
  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value) as unknown;
      return Array.isArray(parsed) ? parsed.map(String) : [];
    } catch {
      return [];
    }
  }
  return [];
}

function mapCase(row: Record<string, unknown>): CaseRecord {
  return {
    id: String(row.id),
    modality: row.modality as ModalityId,
    patternId: String(row.pattern_id),
    patternName: String(row.pattern_name),
    difficulty: row.difficulty as Difficulty,
    version: Number(row.version),
    status: row.status as ReviewStatus,
    signalHash: String(row.signal_hash),
    answerKey: String(row.answer_key),
    answerName: String(row.answer_name),
    keyFindings: parseFindings(row.key_findings),
    teachingNote: String(row.teaching_note),
    pitfall: String(row.pitfall ?? ""),
    physicianName: (row.physician_name as string | null) ?? null,
    physicianCredentials: (row.physician_credentials as string | null) ?? null,
    explanationText: (row.explanation_text as string | null) ?? null,
    explanationVideoUrl: (row.explanation_video_url as string | null) ?? null,
    hasExplanationFile: Boolean(row.explanation_file_name),
  };
}

const CASE_COLUMNS = `id, modality, pattern_id, pattern_name, difficulty, version, status, signal_hash, answer_key, answer_name,
  key_findings, teaching_note, pitfall, physician_name, physician_credentials, explanation_text,
  explanation_video_url, explanation_file_name`;

export async function listCases(): Promise<CaseRecord[]> {
  await ensureCaseBank();
  const rows = await sql<Record<string, unknown>>(`select ${CASE_COLUMNS} from case_records order by modality, pattern_id, id`);
  return rows.map(mapCase);
}

export async function getCase(id: string): Promise<CaseRecord | null> {
  await ensureCaseBank();
  const rows = await sql<Record<string, unknown>>(`select ${CASE_COLUMNS} from case_records where id = $1`, [id]);
  return rows[0] ? mapCase(rows[0]) : null;
}

export async function previewModeEnabled(): Promise<boolean> {
  await ensureCaseBank();
  return (await getSetting("preview_mode", "true")) === "true";
}

export async function requiredApprovals(): Promise<number> {
  const value = Number(await getSetting("required_approvals", "1"));
  return value === 2 ? 2 : 1;
}

export async function learnerVisibleCases(modality?: ModalityId, difficulty?: Difficulty, patternId?: string | null) {
  const previewMode = await previewModeEnabled();
  const cases = (await listCases()).filter(
    (entry) =>
      (!modality || entry.modality === modality) &&
      (!difficulty || entry.difficulty === difficulty) &&
      (!patternId || entry.patternId === patternId) &&
      learnerMaySeeCase(entry.status, previewMode),
  );
  const approvedCount = (await listCases()).filter((entry) => entry.status === "approved").length;
  return { previewMode, approvedCount, cases };
}

export async function approvedReviewers(caseId: string, version: number) {
  return sql<{ reviewer_name: string; reviewer_credentials: string; reviewer_id: string }>(
    `select reviewer_id, reviewer_name, reviewer_credentials
     from case_reviews
     where case_id = $1 and case_version = $2 and decision = 'approve'
     order by created_at`,
    [caseId, version],
  );
}

export function verificationLabel(record: CaseRecord, reviewers: Array<{ reviewer_name: string; reviewer_credentials: string }>) {
  if (record.status !== "approved" || reviewers.length === 0) {
    return { approved: false, label: "Unverified preview case" };
  }
  const names = reviewers.map((reviewer) => {
    const credentials = reviewer.reviewer_credentials.trim();
    return credentials ? `${reviewer.reviewer_name}, ${credentials}` : reviewer.reviewer_name;
  });
  return { approved: true, label: `Verified by ${names.join(" and ")}` };
}

export async function learnerMayOpen(record: CaseRecord): Promise<boolean> {
  return learnerMaySeeCase(record.status, await previewModeEnabled());
}
