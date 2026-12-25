# EKGuide

EKGuide is an education-only EKG rhythm trainer. It generates synthetic lead II rhythm strips, asks the learner for a diagnosis and reasoning, and returns rule-based grading with a teaching explanation.

**For education only, not for clinical diagnosis.**

## What testers can do

- Practice 13 rhythms: normal sinus, sinus bradycardia, sinus tachycardia, atrial fibrillation, atrial flutter, AVNRT/SVT, AVRT (WPW-type), ventricular tachycardia, ventricular fibrillation, first-degree AV block, Mobitz I, Mobitz II, and third-degree AV block.
- Answer in multiple-choice or free-text mode. Abbreviations such as AFib, CHB, and Wenckebach are accepted.
- Switch the strip window among 3, 5, and 10 seconds.
- Track accuracy, streaks, and a spaced-repetition queue in the browser. No account is required.
- Send tester feedback from the app.

If `OPENAI_API_KEY` is configured, EKGuide can add a personalized comment on the learner's reasoning. The correct rhythm is always decided by the rule-based grader. If no key is configured, built-in explanations are used and the app still works end to end.

## Local development

```bash
npm install
npm test
npm run dev
```

Progress is stored in `localStorage` under `ekguide.progress.v1`.
