export type EegPatternId =
  | "normal_awake"
  | "normal_sleep"
  | "focal_slowing"
  | "generalized_slowing"
  | "spike_wave_3hz"
  | "focal_spikes"
  | "burst_suppression"
  | "eye_blink"
  | "muscle_artifact";

export interface EegPatternInfo {
  id: EegPatternId;
  name: string;
  shortName: string;
  family: string;
  summary: string;
  features: string[];
  observationKeywords: string[];
  teaching: string;
  pitfalls: string;
}

export const EEG_PATTERNS: EegPatternInfo[] = [
  {
    id: "normal_awake",
    name: "Normal awake posterior dominant rhythm",
    shortName: "Normal awake",
    family: "Normal",
    summary: "A waking record with a posterior alpha rhythm that is faster and higher over the back of the head.",
    features: [
      "Posterior dominant rhythm, usually 8–12 Hz",
      "Alpha is higher amplitude over occipital channels than frontal channels",
      "Background is continuous and symmetric",
      "No spikes, sharp waves, or persistent focal slowing",
    ],
    observationKeywords: ["alpha", "posterior", "8", "9", "10", "11", "12", "awake", "occipital"],
    teaching:
      "In relaxed wakefulness with the eyes closed, the normal adult EEG shows a posterior dominant rhythm in the alpha range. It is best seen in the occipital and parietal channels and is lower amplitude toward the front. A normal record is organized and roughly symmetric, without epileptiform discharges.",
    pitfalls:
      "Do not call a record abnormal just because faster beta activity is present anteriorly. First check whether a posterior alpha rhythm is present and symmetric.",
  },
  {
    id: "normal_sleep",
    name: "Normal sleep features",
    shortName: "Sleep features",
    family: "Normal",
    summary: "A sleep record with spindles and K-complexes, the landmarks of non-REM stage N2.",
    features: [
      "Sleep spindles, brief 12–14 Hz bursts, often maximal centrally",
      "K-complexes: high-amplitude biphasic waves",
      "Posterior alpha of wakefulness is no longer the dominant background",
      "No evolving seizure pattern",
    ],
    observationKeywords: ["spindle", "k-complex", "k complex", "sleep", "vertex", "n2"],
    teaching:
      "Stage N2 sleep is recognized by sleep spindles and K-complexes. Spindles are brief runs of 12–14 Hz activity, often clearest in central channels. A K-complex is a high-amplitude wave, often followed by a spindle. These are normal sleep features, not seizures.",
    pitfalls:
      "A K-complex can look dramatic. Judge it by its sleep context and by the accompanying spindles, not by amplitude alone.",
  },
  {
    id: "focal_slowing",
    name: "Focal slowing",
    shortName: "Focal slowing",
    family: "Slowing",
    summary: "Slow waves confined to one region, shown here over the left temporal area, with a better organized background elsewhere.",
    features: [
      "Delta or theta slowing maximal in one region",
      "Left temporal channels are slower than the right",
      "Other regions keep a faster background",
      "Slowing is focal, not equally present in every channel",
    ],
    observationKeywords: ["focal", "slow", "delta", "theta", "temporal", "left", "asymmetric"],
    teaching:
      "Focal slowing means the background is abnormally slow in one region while other regions are relatively spared. It can be seen with a local lesion or dysfunction, but this trainer only asks you to recognize the pattern. Compare left and right homologous channels.",
    pitfalls:
      "Eye movements also produce slow waves, but those are frontal and time-locked together. Focal slowing stays over one region and is not just a blink.",
  },
  {
    id: "generalized_slowing",
    name: "Generalized slowing",
    shortName: "Generalized slowing",
    family: "Slowing",
    summary: "The background is slow in a widespread, bilateral way, without a normal posterior alpha rhythm.",
    features: [
      "Theta or delta activity is widespread",
      "Slowing is bilateral rather than confined to one region",
      "Posterior alpha is absent or poorly formed",
      "No single spike focus is required for this pattern",
    ],
    observationKeywords: ["generalized", "diffuse", "slow", "theta", "delta", "bilateral", "no alpha"],
    teaching:
      "Generalized slowing is a bilateral background change. The record looks slow in front and back, and the normal posterior alpha rhythm is lost or replaced by theta. It is a nonspecific sign of a widespread disturbance, not a diagnosis by itself.",
    pitfalls:
      "Drowsiness can slow the background. On this teaching record the slowing is persistent and diffuse, not a brief drowsy drift.",
  },
  {
    id: "spike_wave_3hz",
    name: "3 Hz spike-and-wave",
    shortName: "3 Hz spike-wave",
    family: "Epileptiform",
    summary: "Generalized spike-and-wave discharges repeating at about 3 per second, often higher amplitude toward the front.",
    features: [
      "Spike followed by a slow wave",
      "Repetition rate about 3 Hz",
      "Discharges are generalized and bilaterally synchronous",
      "Often higher amplitude in frontal channels",
    ],
    observationKeywords: ["3 hz", "3hz", "spike", "wave", "generalized", "absence", "bilateral"],
    teaching:
      "Classic absence patterns show generalized spike-and-wave discharges at about 3 Hz. Each spike is followed by a slow wave, and the complexes repeat regularly across both hemispheres. This teaching record is a pattern-recognition exercise, not a clinical diagnosis.",
    pitfalls:
      "Muscle artifact is fast and irregular. Spike-and-wave is a repeating spike-then-wave complex at a steady rate.",
  },
  {
    id: "focal_spikes",
    name: "Focal epileptiform spikes",
    shortName: "Focal spikes",
    family: "Epileptiform",
    summary: "Sharp epileptiform discharges arising from one region, shown here with a left temporal phase reversal.",
    features: [
      "Spikes or sharp waves confined to one region",
      "Left temporal channels show the discharges",
      "Bipolar phase reversal can point to the involved electrode",
      "The rest of the record is not continuously filled with the same discharge",
    ],
    observationKeywords: ["spike", "sharp", "focal", "temporal", "left", "phase reversal", "epileptiform"],
    teaching:
      "A focal spike is a brief pointed transient that stands out from the background and is limited to one region. In a bipolar montage, a phase reversal means neighboring channels deflect toward or away from the electrode where the discharge is maximal. Here the left temporal chain is the place to look.",
    pitfalls:
      "Not every sharp transient is epileptiform. Look for a field, a consistent location, and a waveform that is clearly sharper than the background.",
  },
  {
    id: "burst_suppression",
    name: "Burst suppression",
    shortName: "Burst suppression",
    family: "Critical",
    summary: "Bursts of mixed activity alternate with periods of very low-voltage suppression.",
    features: [
      "Bursts of higher-voltage mixed activity",
      "Separated by suppressed, nearly flat intervals",
      "The pattern is generalized",
      "No continuous normal background between bursts",
    ],
    observationKeywords: ["burst", "suppression", "flat", "alternating", "low voltage"],
    teaching:
      "Burst suppression alternates bursts of activity with intervals that are nearly flat. It is a severe, nonspecific pattern. On a teaching record, the key observation is the alternation itself: burst, suppression, burst.",
    pitfalls:
      "A disconnected electrode can look flat in one channel. Burst suppression affects the record broadly, with bursts returning together.",
  },
  {
    id: "eye_blink",
    name: "Eye-blink artifact",
    shortName: "Eye blinks",
    family: "Artifact",
    summary: "High-amplitude slow transients maximal in the frontal channels, typical of eye blinks.",
    features: [
      "Slow, high-amplitude transients",
      "Maximal at Fp1 and Fp2",
      "Amplitude falls off quickly toward posterior channels",
      "The posterior background can still show faster activity",
    ],
    observationKeywords: ["blink", "eye", "frontal", "fp1", "fp2", "artifact", "slow transient"],
    teaching:
      "Eye blinks produce large slow potentials at the front of the head. In a bipolar montage they are most obvious in channels that include Fp1 or Fp2, and they fade toward the back. They are artifact, not cerebral slowing, when the field is frontal and the posterior rhythm is preserved.",
    pitfalls:
      "Frontal slowing from the brain is usually more persistent. Blink artifact is intermittent and frontally maximal.",
  },
  {
    id: "muscle_artifact",
    name: "Muscle artifact",
    shortName: "Muscle",
    family: "Artifact",
    summary: "Fast, irregular muscle activity, often strongest over temporal channels, riding on the EEG.",
    features: [
      "High-frequency, irregular hash",
      "Often maximal in temporal or frontal channels",
      "Faster than beta and not a rhythmic spike-and-wave pattern",
      "Underlying slower rhythms may still be visible between bursts of muscle",
    ],
    observationKeywords: ["muscle", "emg", "fast", "temporal", "artifact", "hash", "myogenic"],
    teaching:
      "Muscle artifact is fast, irregular, and often strongest where scalp muscle is active, especially temporal channels. It can hide the EEG, but it does not have the repeating spike-and-wave structure of a generalized discharge.",
    pitfalls:
      "Do not count muscle spikes as epileptiform spikes. Muscle is faster, more irregular, and often limited to the same channels for a stretch of the record.",
  },
];

export const EEG_BY_ID = Object.fromEntries(EEG_PATTERNS.map((pattern) => [pattern.id, pattern])) as Record<
  EegPatternId,
  EegPatternInfo
>;

export const EEG_DIFFICULTY_POOL: Record<"beginner" | "intermediate" | "advanced", EegPatternId[]> = {
  beginner: ["normal_awake", "spike_wave_3hz", "eye_blink", "muscle_artifact", "burst_suppression"],
  intermediate: [
    "normal_awake",
    "normal_sleep",
    "focal_slowing",
    "generalized_slowing",
    "spike_wave_3hz",
    "focal_spikes",
    "eye_blink",
    "muscle_artifact",
  ],
  advanced: EEG_PATTERNS.map((pattern) => pattern.id),
};

export const EEG_DISTRACTORS: Record<EegPatternId, EegPatternId[]> = {
  normal_awake: ["normal_sleep", "generalized_slowing", "eye_blink"],
  normal_sleep: ["normal_awake", "generalized_slowing", "burst_suppression"],
  focal_slowing: ["generalized_slowing", "eye_blink", "focal_spikes"],
  generalized_slowing: ["focal_slowing", "normal_awake", "normal_sleep"],
  spike_wave_3hz: ["focal_spikes", "muscle_artifact", "generalized_slowing"],
  focal_spikes: ["spike_wave_3hz", "muscle_artifact", "focal_slowing"],
  burst_suppression: ["generalized_slowing", "normal_sleep", "focal_slowing"],
  eye_blink: ["focal_slowing", "normal_awake", "generalized_slowing"],
  muscle_artifact: ["focal_spikes", "spike_wave_3hz", "normal_awake"],
};
