# Adaptive Medical Learning Tool

Adaptive learning for healthcare professionals who want sharper interpretation of EKGs, EEGs, and other clinical tests. The current app, **EKGuide**, serves a fixed bank of synthetic practice records, asks for observations, reasoning, and a final interpretation, and returns immediate teaching feedback.

**For education only. Not for clinical diagnosis, patient care, or treatment decisions.**

## Why this exists

Clinicians and trainees learn pattern recognition by seeing many examples and getting a clear explanation of what mattered. EKGuide is a practice loop for that work: a new synthetic case, a structured read, and feedback that separates what the learner noticed from the final answer.

The records are generated for teaching. They are not patient recordings.

## Features

- Fixed, versioned case bank with 8 stored cases for each EKG rhythm and EEG pattern
- Learner practice limited to clinician-approved cases, with a preview mode for unverified testing
- Protected reviewer portal and an admin view for invites, coverage, and review-log export
- EKG and EEG practice in one trainer, with a modality picker
- Multiple-choice and free-text answers
- Rule-based grading with common synonyms and abbreviations
- Separate scores for observations, reasoning, and the final answer
- Built-in teaching notes and explanations
- Optional Google Gemini comments on the learner’s reasoning
- EKG time windows of 3, 5, and 10 seconds
- EEG time windows of 10, 15, and 30 seconds, with sensitivity controls
- Progress, streaks, and a spaced-repetition queue stored in the browser
- Tester feedback form
- Education-only notice on every screen

No account is required.

## Modalities and patterns

### EKG

Synthetic lead II rhythm strips at 25 mm/s and 10 mm/mV.

- Normal sinus rhythm
- Sinus bradycardia
- Sinus tachycardia
- Atrial fibrillation
- Atrial flutter
- AVNRT / SVT
- AVRT (WPW-type)
- Ventricular tachycardia
- Ventricular fibrillation
- First-degree AV block
- Mobitz I
- Mobitz II
- Third-degree AV block

### EEG

Synthetic 16-channel records on a longitudinal bipolar montage, displayed at 30 mm/s.

- Normal awake posterior dominant rhythm
- Normal sleep features
- Focal slowing
- Generalized slowing
- 3 Hz spike-and-wave
- Focal epileptiform spikes
- Burst suppression
- Eye-blink artifact
- Muscle artifact

Later modalities can plug in with their own generator, renderer, answer key, synonyms, and explanations.

## Screenshots

![EKG practice screen](docs/screenshots/ekg-practice.jpg)

![EEG tracing on a longitudinal bipolar montage](docs/screenshots/eeg-tracing.jpg)

![EEG feedback with separate scores](docs/screenshots/eeg-feedback.jpg)

![Approved case showing a physician explanation after the answer](docs/screenshots/physician-explanation.jpg)

![About page describing how cases are verified](docs/screenshots/about.jpg)

## Tech stack

- Next.js 15 and React 19
- TypeScript
- Tailwind CSS 4
- Vitest
- Postgres for tester feedback, the case-review workflow, and the Gemini daily cap, with a local PGlite fallback
- Google Gemini (`gemini-3.8-flash`) for optional provisional semantic feedback

## Local setup

```bash
npm install
npm test
npm run dev
```

Open the local URL printed by Next.js.

Progress is stored in the browser under `ekguide.progress.v2`. Older EKG progress in `ekguide.progress.v1` is migrated on load.

## Environment variables

| Variable | Required | Purpose |
| --- | --- | --- |
| `GEMINI_API_KEY` | No | Server-side key for optional Gemini comments. Never commit this value. |
| `DATABASE_URL` | No for local practice | Postgres connection used by the published app for feedback, review state, and the daily Gemini cap. |
| `REVIEW_ADMIN_KEY` | Yes for reviewer invites | Server-side admin key for `/admin`. Never commit this value. |

If `GEMINI_API_KEY` is unset, EKGuide uses its built-in explanations and still works end to end.

Do not put API keys in the repository, screenshots, or client-side code.

## AI usage and abuse limits

Gemini is used only for optional, provisional skill-level feedback on observations and reasoning. The correct interpretation and numerical scores are always decided by the rule-based grader. The AI assessment must preserve that verdict and pass the structured response and evidence checks described below. The server falls back to the built-in feedback when it cannot validate the result.

When a key is configured, the server applies:

- Per visitor: 3 Gemini comments per 10 minutes, and 6 per day
- Whole app: 4 Gemini calls per minute, and 12 per day
- Length limits on the interpretation, observations, and reasoning

If the key is missing, a limit is reached, or Gemini errors, the app falls back to the built-in explanation.

Do not enter personal or patient information. On Google’s free Gemini tier, prompts may be used to improve Google’s products.

## Case bank and review workflow

Cases are generated once from the existing EKG and EEG generators with fixed seeds, then stored under `data/case-bank/`. Each case keeps the signal, metadata, answer key, key findings, and teaching note. The bank currently contains 8 cases per pattern: 104 EKG cases and 72 EEG cases.

Review status is one of `draft`, `in_review`, `approved`, or `needs_changes`. Each decision stores the reviewer name, credentials, date, comments, and case version. If a case’s signal or answer key changes, that case returns to `draft` and earlier approvals no longer count.

Learners see only approved cases. Until approvals exist, the app shows **Preview: cases not yet clinician-verified**. An administrator can turn preview mode on so unreviewed cases remain available for testing; those cases are labeled unverified. An approved case shows a badge such as **Verified by Dr. X, MD**.

The default is one independent approval per case. An administrator can require two different reviewers.

### Onboard a reviewer

1. Set `REVIEW_ADMIN_KEY` on the server. Do not commit the value.
2. Open `/admin` and sign in with that key.
3. Enter the physician’s name and credentials, then choose **Issue invite**.
4. Send the reviewer the one-time access code or the invite link. The server stores only a hash of the code.
5. The reviewer opens `/review`, enters the code, and steps through cases. The portal shows the tracing at full length with grid and calipers, plus the answer key, findings, and teaching note.
6. The reviewer can edit the teaching note, add a physician explanation, approve the case, or request changes with a comment.

A physician explanation can be text, a YouTube or unlisted YouTube link, or an uploaded MP4/WebM file up to 8 MB. Learners see it after they answer, attributed to the physician.

The admin view lists coverage for each pattern, reviewer activity, and a CSV export of the review log. Revoking an invite ends that reviewer’s access.

To rebuild the stored signals after a generator change, run `npm run build:cases`. That changes signal hashes, so affected cases return to draft and need review again.

## Clinical review needed

The stored EKG and EEG records, answer keys, synonyms, and teaching notes still need review by a qualified clinician before anyone treats them as a validated teaching standard. In particular, review:

- EKG rhythm morphology, rates, and distractors
- EEG montage labels, polarity, and the appearance of each teaching pattern
- Whether the synthetic records are acceptable for education
- Grading synonyms and the observation, reasoning, and answer scores
- Any Gemini comment behavior after a key is configured

## Roadmap

- More modalities, including other scans and clinical reports
- Baseline and reassessment reports
- An AI tutor grounded in approved sources
- Clinician review of every pattern, explanation, and score

## Disclaimer

EKGuide is an education tool. It does not diagnose, monitor, or recommend treatment. Synthetic practice records are not a substitute for supervised clinical training or care of a real patient.

## Development branch: confidence, self-correction, and semantic skill assessment

This prototype moves EKGuide toward more informative formative assessment without replacing its deterministic grading or changing the clinical case bank. It records how a learner reaches an interpretation and provides provisional, skill-specific feedback on their written reasoning.

### Confidence and self-correction

**Why:** A correct final answer alone cannot show whether a learner recognized the pattern immediately, reasoned through an initial mistake, or guessed. An incorrect answer with high confidence can also reveal a misconception worth revisiting. Recording independent initial and final confidence alongside the outcome makes these distinctions visible without awarding or subtracting points for confidence.

The assessment separates first impressions from final answers in both multiple-choice and free-text modes:

1. Record an initial interpretation and optional confidence rating, or skip the first impression.
2. Write observations and reasoning in free text. A saved first impression is read-only.
3. Keep or revise the interpretation and optionally record a fresh final confidence rating. Initial confidence never carries over, and changing an answer clears its current rating. Only the final submission reveals grading feedback.

Both interpretations are evaluated through the same existing rule-based grader. No AI key is required; confidence and revision outcomes do not affect grades. Skipped first impressions do not count as revisions.

The Progress view summarizes the most recent 40 locally stored attempts, including mean final confidence, high-confidence misses (80% or higher), and self-corrections. Unrated responses are excluded from confidence averages. Only derived outcomes and confidence ratings are added to browser history, not the raw initial interpretation. Existing browser progress remains compatible.

Validate with:

```powershell
npm.cmd test
npx.cmd tsc --noEmit
npm.cmd run dev
```

For a direct API smoke test against a fresh in-memory preview database (does not change local practice records), run:
```powershell
npx.cmd tsx scripts/smoke-reflection.ts
```

### Provisional semantic skill assessment

**Why:** Rule-based answer normalization and scoring provide a stable, explainable baseline, but rigid keyword matching can miss equivalent language, negation, approximate measurements, or contradictions in free-text responses. The semantic prototype offers a way to evaluate the meaning of written observations against the stored case, while keeping final interpretation correctness and numerical scores independent of AI. It distinguishes an unaddressed or uncertain skill from an explicitly incorrect statement.

The same `/api/explain` endpoint now requests structured skill-level assessments rather than a generic Gemini comment. It sends the existing case findings, measurements, a modality-specific rubric and the learner's written observations/reasoning. Each skill is assessed as correct, partial, incorrect, not addressed or uncertain. The server validates the response structure, fixed verdict, skill IDs, verbatim learner evidence and references to the case; it rejects malformed or unsupported results and displays built-in feedback. This validation does not prove semantic correctness; test with clinician-reviewed examples before relying on AI feedback.

The existing numerical score remains a separate built-in baseline; the provisional AI result does not modify grades or browser progress. EKG and EEG have separate rubrics. EKG covers rate, regularity, atrial activity, AV conduction, QRS characteristics, and interpretive reasoning. EEG covers background activity, distribution, morphology, timing, artifact discrimination, and interpretive reasoning. Each demonstrated or incorrect skill must cite the learner's actual wording and a stored case reference. That traceability helps learners and reviewers inspect why feedback was shown, but is not a substitute for validation of the model's clinical judgment. Skill history and adaptive selection are future work. No extra AI request is made beyond the existing explanation request, and empty written responses do not use Gemini quota.

To enable live semantic grading, create `.env.local` in the project root (the same folder as `package.json`) and set `GEMINI_API_KEY=your_key_here`. Obtain a key from Google AI Studio. Keep this file local and restart the dev server. Do not put a real key in `.env.example`, source code, or Git. Without a key, the app still runs with built-in feedback. Do not enter personal or patient information.

Run a no-network smoke test of the route with a simulated AI response:

```powershell
npx.cmd tsx scripts/smoke-semantic.ts
```

This prototype is for educational use only. Per-student accounts and server-side profiles are not yet implemented.

### Verification and test results

The following checks were executed locally on December 31, 2026, on Windows, with the modified prototype:

| Check | Result | Coverage |
| --- | --- | --- |
| `npm.cmd test` | Pass: 60 tests across 14 test files | Existing EKG/EEG generation, grading, scoring, case-bank and review tests, plus reflection state/outcomes and semantic response validation |
| `npx.cmd tsc --noEmit` | Pass (exit 0) | TypeScript type checking |
| `npx.cmd tsx scripts/smoke-reflection.ts` | Pass (exit 0) | Multiple-choice and free-text revisions, skipped first impressions, explicit 0% confidence, independent initial/final ratings, and unchanged legacy scores |
| `npx.cmd tsx scripts/smoke-semantic.ts` | Pass (exit 0) | No API key, no written response, accepted structured mock AI response, rejected fabricated evidence, and unchanged built-in scores |

A reflection API test demonstrated a self-correction from an incorrect initial answer (35% confidence) to a correct final answer (90% confidence), without changing the underlying scoring. The semantic API test intercepted the AI transport rather than calling Gemini; it demonstrated that a real learner quote and valid reference can be accepted, while fabricated evidence is discarded and the application returns built-in feedback. These checks used an in-memory preview database rather than modifying the learner's local database.

Passing these checks establishes software behavior, not medical validity or live-model accuracy. Live Gemini responses, clinical assessment reliability, and longer-term learning outcomes still require separate evaluation with clinician-reviewed cases and representative learner responses. The prototype does not implement per-student accounts, longitudinal server-side skill profiles, or adaptive difficulty based on semantic skill history.
