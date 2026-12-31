# Adaptive Medical Learning Tool

Adaptive learning for healthcare professionals who want sharper interpretation of EKGs, EEGs, and other clinical tests. The current app, **EKGuide**, generates synthetic practice records, asks for observations, reasoning, and a final interpretation, and returns immediate teaching feedback.

**For education only. Not for clinical diagnosis, patient care, or treatment decisions.**

## Why this exists

Clinicians and trainees learn pattern recognition by seeing many examples and getting a clear explanation of what mattered. EKGuide is a practice loop for that work: a new synthetic case, a structured read, and feedback that separates what the learner noticed from the final answer.

The records are generated for teaching. They are not patient recordings.

## Features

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

![About page with the education and AI notes](docs/screenshots/about.jpg)

## Tech stack

- Next.js 15 and React 19
- TypeScript
- Tailwind CSS 4
- Vitest
- Postgres for tester feedback and the Gemini daily cap, with a local PGlite fallback
- Google Gemini (`gemini-3.8-flash`) for optional reasoning comments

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
| `DATABASE_URL` | No for local practice | Postgres connection used by the published app for feedback and the daily Gemini cap. |

If `GEMINI_API_KEY` is unset, EKGuide uses its built-in explanations and still works end to end.

Do not put API keys in the repository, screenshots, or client-side code.

## AI usage and abuse limits

Gemini is used only for optional comments on observations and reasoning. The correct interpretation is always decided by the rule-based grader. A Gemini comment is shown only when it agrees with that verdict.

When a key is configured, the server applies:

- Per visitor: 3 Gemini comments per 10 minutes, and 6 per day
- Whole app: 4 Gemini calls per minute, and 12 per day
- Length limits on the interpretation, observations, and reasoning

If the key is missing, a limit is reached, or Gemini errors, the app falls back to the built-in explanation.

Do not enter personal or patient information. On Google’s free Gemini tier, prompts may be used to improve Google’s products.

## Clinical review needed

The EKG and EEG records, answer keys, synonyms, and teaching notes need review by a qualified clinician before anyone treats them as a validated teaching standard. In particular, review:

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
