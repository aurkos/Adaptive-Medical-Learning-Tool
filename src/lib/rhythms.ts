export type RhythmId =
  | "nsr"
  | "sinus_brady"
  | "sinus_tach"
  | "afib"
  | "aflutter"
  | "avnrt"
  | "avrt"
  | "vt"
  | "vf"
  | "avb1"
  | "mobitz1"
  | "mobitz2"
  | "avb3";

export type Difficulty = "beginner" | "intermediate" | "advanced";

export interface RhythmInfo {
  id: RhythmId;
  name: string;
  shortName: string;
  family: string;
  summary: string;
  features: string[];
  teaching: string;
  pitfalls: string;
}

export const RHYTHMS: RhythmInfo[] = [
  {
    id: "nsr",
    name: "Normal sinus rhythm",
    shortName: "NSR",
    family: "Sinus",
    summary: "A regular rhythm at 60–100/min with an upright P wave before every narrow QRS.",
    features: [
      "Ventricular rate 60–100/min",
      "Regular R–R intervals",
      "Upright P wave before every QRS in lead II",
      "Constant PR interval, usually 120–200 ms",
      "Narrow QRS complex",
    ],
    teaching:
      "Normal sinus rhythm starts in the sinus node. In lead II the P wave is upright, each P wave conducts to a QRS, and the PR interval stays constant. Rate alone does not make the rhythm sinus: the P-wave shape and 1:1 conduction do.",
    pitfalls:
      "Do not call a rhythm normal sinus just because it is regular and narrow. Check the rate and confirm a sinus P wave before each QRS.",
  },
  {
    id: "sinus_brady",
    name: "Sinus bradycardia",
    shortName: "Sinus brady",
    family: "Sinus",
    summary: "Sinus rhythm slower than 60/min, with the same P–QRS relationship as normal sinus rhythm.",
    features: [
      "Ventricular rate under 60/min",
      "Regular R–R intervals",
      "Upright sinus P wave before every QRS",
      "Constant, normal PR interval",
      "Narrow QRS complex",
    ],
    teaching:
      "Sinus bradycardia is sinus rhythm at a rate below 60/min. The atrial and ventricular rates match, and every P wave conducts. Athletes, sleep, and high vagal tone can produce it; the tracing itself only shows the rate and sinus morphology.",
    pitfalls:
      "A slow ventricular rate with P waves that march through independently is complete heart block, not sinus bradycardia.",
  },
  {
    id: "sinus_tach",
    name: "Sinus tachycardia",
    shortName: "Sinus tach",
    family: "Sinus",
    summary: "Sinus rhythm faster than 100/min, usually with visible P waves and a narrow QRS.",
    features: [
      "Ventricular rate over 100/min",
      "Regular R–R intervals",
      "Upright P wave before every QRS",
      "Constant PR interval",
      "Narrow QRS complex",
    ],
    teaching:
      "Sinus tachycardia is the sinus node firing quickly. Look for a P wave locked to each QRS. As the rate rises, the P wave may sit close to the preceding T wave, but the rhythm stays regular and each QRS is narrow.",
    pitfalls:
      "A regular narrow tachycardia without clear sinus P waves is more consistent with AVNRT or another SVT than with sinus tachycardia.",
  },
  {
    id: "afib",
    name: "Atrial fibrillation",
    shortName: "AF",
    family: "Atrial",
    summary: "An irregularly irregular rhythm with no organized P waves and a fibrillatory baseline.",
    features: [
      "Irregularly irregular R–R intervals",
      "No discrete P waves",
      "Fine fibrillatory baseline between QRS complexes",
      "Usually a narrow QRS unless conduction is abnormal",
    ],
    teaching:
      "In atrial fibrillation the atria quiver instead of contracting in an organized way, so the baseline is irregular and P waves are absent. AV-node conduction is erratic, which makes the ventricular rhythm irregularly irregular. Measure several R–R intervals before calling the rhythm regular.",
    pitfalls:
      "A regular narrow tachycardia is not atrial fibrillation, even if P waves are hard to see. Irregularity is the feature that separates AF from AVNRT.",
  },
  {
    id: "aflutter",
    name: "Atrial flutter",
    shortName: "Flutter",
    family: "Atrial",
    summary: "Organized atrial activity near 300/min, often with a sawtooth baseline and regular ventricular conduction.",
    features: [
      "Continuous flutter waves, often sawtooth in lead II",
      "Atrial rate typically about 300/min",
      "Ventricular rhythm often regular when conduction is fixed, such as 2:1, 3:1, or 4:1",
      "No flat isoelectric baseline between QRS complexes",
    ],
    teaching:
      "Atrial flutter is a macro-reentrant atrial rhythm. In lead II the flutter waves are often negative and sawtooth, without a flat baseline. The ventricles respond to every second, third, or fourth flutter wave, so the ventricular rate is a fraction of the atrial rate. At 2:1 conduction the ventricular rate is often about 150/min.",
    pitfalls:
      "Do not dismiss a regular tachycardia at 150/min as sinus tachycardia until you have looked for flutter waves in the baseline.",
  },
  {
    id: "avnrt",
    name: "AVNRT / SVT",
    shortName: "AVNRT",
    family: "SVT",
    summary: "A regular narrow-complex tachycardia, usually without visible P waves because they are buried in the QRS.",
    features: [
      "Regular narrow-complex tachycardia, often 160–220/min",
      "P waves usually not visible, or hidden at the end of the QRS",
      "Sudden onset is typical clinically, though a single strip shows the ongoing rhythm",
      "QRS duration usually under 120 ms",
    ],
    teaching:
      "AV nodal reentrant tachycardia uses a circuit inside the AV node. The atria and ventricles activate nearly together, so retrograde P waves are often buried in the QRS and the strip looks like a regular narrow tachycardia with no P waves. It is one common form of paroxysmal SVT.",
    pitfalls:
      "Regularity and a narrow QRS argue against atrial fibrillation. If retrograde P waves are clearly seen after the QRS, consider AVRT instead.",
  },
  {
    id: "avrt",
    name: "AVRT (WPW-type)",
    shortName: "AVRT",
    family: "SVT",
    summary: "A regular reentrant tachycardia using an accessory pathway, shown here with retrograde P waves after the QRS.",
    features: [
      "Regular tachycardia, often 170–230/min",
      "Usually a narrow QRS in orthodromic AVRT",
      "Retrograde P waves visible after the QRS, with a short RP interval",
      "P waves inverted in lead II when the atria are activated from below",
    ],
    teaching:
      "AV reentrant tachycardia uses the AV node and an accessory pathway as the two limbs of a circuit. In the common orthodromic form, the QRS is narrow and the atria are activated retrograde, so an inverted P wave may appear shortly after the QRS in lead II. That short-RP pattern is the clue that separates this strip from AVNRT, where the P wave is usually buried.",
    pitfalls:
      "This trainer shows orthodromic AVRT. A delta wave and short PR belong to pre-excited sinus rhythm, which is a different tracing from the tachycardia itself.",
  },
  {
    id: "vt",
    name: "Ventricular tachycardia",
    shortName: "VT",
    family: "Ventricular",
    summary: "A regular wide-complex tachycardia arising below the AV node.",
    features: [
      "Wide QRS, typically 120 ms or more",
      "Regular ventricular rhythm, often 140–200/min",
      "AV dissociation may be visible as P waves marching independently",
      "T waves often opposite in direction to the QRS",
    ],
    teaching:
      "Monomorphic ventricular tachycardia produces repeated wide QRS complexes at a fast, regular rate. When sinus P waves continue independently, they march through the strip and are unrelated to the QRS complexes. Treat a regular wide-complex tachycardia as VT until proven otherwise in real care; this app is only for rhythm recognition practice.",
    pitfalls:
      "SVT with aberrancy can also be wide, but a very wide QRS and AV dissociation strongly favor VT on a teaching strip.",
  },
  {
    id: "vf",
    name: "Ventricular fibrillation",
    shortName: "VF",
    family: "Ventricular",
    summary: "Chaotic ventricular activity with no organized QRS complexes.",
    features: [
      "No identifiable P waves, QRS complexes, or T waves",
      "Irregular, chaotic baseline",
      "Amplitude and shape change from moment to moment",
      "No measurable regular ventricular rate",
    ],
    teaching:
      "Ventricular fibrillation is disorganized ventricular activation. The strip has no repeating QRS pattern and no reliable rate. Coarse VF has larger undulations; fine VF is lower amplitude. Either way, the tracing is chaotic rather than a fast run of identical wide complexes.",
    pitfalls:
      "Ventricular tachycardia still has repeating QRS complexes. If you can march out similar beats, it is not VF.",
  },
  {
    id: "avb1",
    name: "First-degree AV block",
    shortName: "1° AV block",
    family: "AV block",
    summary: "Every P wave conducts, but the PR interval is longer than 200 ms.",
    features: [
      "PR interval greater than 200 ms",
      "Constant PR interval",
      "Every P wave followed by a QRS",
      "Usually a regular rhythm with a narrow QRS",
    ],
    teaching:
      "First-degree AV block is delayed conduction through the AV node or His–Purkinje system. It is still 1:1 conduction: no beats are dropped. The defining measurement is a PR interval longer than five small squares, or 200 ms, at standard paper speed.",
    pitfalls:
      "A long PR with dropped QRS complexes is second-degree block, not first-degree block.",
  },
  {
    id: "mobitz1",
    name: "Second-degree AV block, Mobitz I",
    shortName: "Mobitz I",
    family: "AV block",
    summary: "Progressive PR lengthening until a P wave fails to conduct. Also called Wenckebach.",
    features: [
      "PR interval lengthens from beat to beat",
      "A P wave is eventually not followed by a QRS",
      "Grouped beating",
      "The PR interval after the dropped beat is shorter again",
      "QRS usually narrow",
    ],
    teaching:
      "Mobitz I, or Wenckebach, is usually AV-nodal. The PR interval grows until one atrial impulse blocks, then the cycle repeats. The pause is less than twice the previous R–R interval, and the QRS is typically narrow. Compare the PR before the dropped beat with the PR after it.",
    pitfalls:
      "If the PR interval stays constant and a QRS is suddenly dropped, that pattern is Mobitz II, not Wenckebach.",
  },
  {
    id: "mobitz2",
    name: "Second-degree AV block, Mobitz II",
    shortName: "Mobitz II",
    family: "AV block",
    summary: "Constant PR intervals with sudden dropped QRS complexes, often with a wide QRS.",
    features: [
      "Constant PR interval on conducted beats",
      "Sudden nonconducted P waves",
      "No progressive PR lengthening",
      "QRS often wide because the block is often below the AV node",
    ],
    teaching:
      "Mobitz II is intermittent failure of conduction, often in the His–Purkinje system. Conducted beats keep the same PR interval, then a P wave suddenly produces no QRS. Because the disease is often infranodal, the QRS is frequently wide. This pattern is more concerning than typical Wenckebach.",
    pitfalls:
      "Measure several PR intervals. Lengthening PR intervals point to Mobitz I even if a beat is dropped.",
  },
  {
    id: "avb3",
    name: "Third-degree AV block",
    shortName: "3° AV block",
    family: "AV block",
    summary: "Complete AV dissociation: P waves and QRS complexes march independently, and the atrial rate is faster than the escape rhythm.",
    features: [
      "P waves regular and unrelated to QRS complexes",
      "QRS complexes regular at the escape rate",
      "Atrial rate faster than ventricular rate",
      "PR intervals vary with no fixed relationship",
      "Escape QRS may be narrow (junctional) or wide (ventricular)",
    ],
    teaching:
      "In third-degree, or complete, AV block, no atrial impulses conduct to the ventricles. The atria and ventricles each keep their own regular rhythm. The ventricular escape is slower than the atrial rate. A narrow escape suggests a junctional pacemaker; a wide, slow escape suggests a ventricular pacemaker.",
    pitfalls:
      "If every P wave conducts, even with a long PR, the rhythm is not complete heart block. Look for P waves that land on QRS complexes and ST segments with no fixed PR.",
  },
];

export const RHYTHM_BY_ID: Record<RhythmId, RhythmInfo> = Object.fromEntries(
  RHYTHMS.map((rhythm) => [rhythm.id, rhythm]),
) as Record<RhythmId, RhythmInfo>;

export const DIFFICULTY_POOL: Record<Difficulty, RhythmId[]> = {
  beginner: ["nsr", "sinus_brady", "sinus_tach", "afib", "aflutter", "avnrt", "avb1", "avb3"],
  intermediate: [
    "nsr",
    "sinus_brady",
    "sinus_tach",
    "afib",
    "aflutter",
    "avnrt",
    "avrt",
    "vt",
    "avb1",
    "mobitz1",
    "avb3",
  ],
  advanced: RHYTHMS.map((rhythm) => rhythm.id),
};

export const MCQ_DISTRACTORS: Record<RhythmId, RhythmId[]> = {
  nsr: ["sinus_brady", "sinus_tach", "avb1"],
  sinus_brady: ["nsr", "avb3", "mobitz1"],
  sinus_tach: ["avnrt", "aflutter", "nsr"],
  afib: ["aflutter", "avnrt", "nsr"],
  aflutter: ["afib", "sinus_tach", "avnrt"],
  avnrt: ["avrt", "sinus_tach", "afib"],
  avrt: ["avnrt", "sinus_tach", "vt"],
  vt: ["avnrt", "vf", "avrt"],
  vf: ["vt", "afib", "aflutter"],
  avb1: ["nsr", "mobitz1", "avb3"],
  mobitz1: ["mobitz2", "avb1", "avb3"],
  mobitz2: ["mobitz1", "avb3", "avb1"],
  avb3: ["mobitz2", "sinus_brady", "mobitz1"],
};

export function rhythmName(id: RhythmId): string {
  return RHYTHM_BY_ID[id].name;
}
