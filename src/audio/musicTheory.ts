import { NoteZone, PlayMode, ScaleType, WarmupExercise } from "../types/music";

export const NOTE_NAMES = [
  "C",
  "C#",
  "D",
  "Eb",
  "E",
  "F",
  "F#",
  "G",
  "Ab",
  "A",
  "Bb",
  "B",
] as const;

export const SCALE_DEFINITIONS: Record<
  ScaleType,
  { label: string; intervals: number[] }
> = {
  happy: { label: "Happy & Bright", intervals: [0, 2, 4, 5, 7, 9, 11, 12] },
  sweet: { label: "Sweet & Easy", intervals: [0, 2, 4, 7, 9, 12, 14, 16] },
  soft: { label: "Soft & Cozy", intervals: [0, 2, 3, 5, 7, 8, 10, 12] },
  dreamy: { label: "Dreamy", intervals: [0, 2, 4, 6, 7, 9, 11, 12] },
};

const ZONE_COLORS = [
  "#E14D7A",
  "#F26D5B",
  "#F59E0B",
  "#10B981",
  "#0EA5E9",
  "#6366F1",
  "#A855F7",
  "#EC4899",
];

export function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export function midiToLabel(midi: number): {
  noteName: string;
  octave: number;
  full: string;
} {
  const rounded = Math.round(midi);
  const noteIdx = ((rounded % 12) + 12) % 12;
  const octave = Math.floor(rounded / 12) - 1;
  const noteName = NOTE_NAMES[noteIdx];
  return { noteName, octave, full: `${noteName}${octave}` };
}

export function freqToMidiFloat(freq: number): number {
  return 69 + 12 * Math.log2(freq / 440);
}

export function buildStageZones(
  rootIndex: number,
  octave: number,
  scale: ScaleType,
  mode: PlayMode
): NoteZone[] {
  const rootMidi = (octave + 1) * 12 + rootIndex;

  if (mode === "melody") {
    const { intervals } = SCALE_DEFINITIONS[scale];
    return intervals.map((semis, idx) => {
      const midi = rootMidi + semis;
      const { full } = midiToLabel(midi);
      return {
        id: `note-${idx}`,
        label: full,
        midi,
        freq: midiToFreq(midi),
        color: ZONE_COLORS[idx % ZONE_COLORS.length],
      };
    });
  }

  const isSoft = scale === "soft";
  const chordDefs = isSoft
    ? [
        { suffix: "m", rootOffset: 0, intervals: [0, 3, 7, 12] },
        { suffix: "", rootOffset: 3, intervals: [0, 4, 7, 12] },
        { suffix: "m", rootOffset: 5, intervals: [0, 3, 7, 12] },
        { suffix: "m", rootOffset: 7, intervals: [0, 3, 7, 12] },
        { suffix: "", rootOffset: 8, intervals: [0, 4, 7, 12] },
        { suffix: "", rootOffset: 10, intervals: [0, 4, 7, 12] },
      ]
    : [
        { suffix: "", rootOffset: 0, intervals: [0, 4, 7, 12] },
        { suffix: "m", rootOffset: 2, intervals: [0, 3, 7, 12] },
        { suffix: "m", rootOffset: 4, intervals: [0, 3, 7, 12] },
        { suffix: "", rootOffset: 5, intervals: [0, 4, 7, 12] },
        { suffix: "", rootOffset: 7, intervals: [0, 4, 7, 12] },
        { suffix: "m", rootOffset: 9, intervals: [0, 3, 7, 12] },
      ];

  return chordDefs.map((ch, idx) => {
    const baseMidi = rootMidi + ch.rootOffset - 12;
    const chordMidis = ch.intervals.map((i) => baseMidi + i);
    const rootNote = NOTE_NAMES[(rootIndex + ch.rootOffset) % 12];
    return {
      id: `chord-${idx}`,
      label: `${rootNote}${ch.suffix}`,
      midi: baseMidi,
      freq: midiToFreq(baseMidi),
      chordMidis,
      color: ZONE_COLORS[idx % ZONE_COLORS.length],
    };
  });
}

export const WARMUP_EXERCISES: WarmupExercise[] = [
  {
    id: "hum-along",
    title: "Cozy Hum",
    semitones: [0, 2, 4, 2, 0],
    description: "Easy little bounce up and down to wake up your voice.",
  },
  {
    id: "five-steps",
    title: "Up & Down Steps",
    semitones: [0, 2, 4, 5, 7, 5, 4, 2, 0],
    description: "Gentle stepping stones for smooth singing.",
  },
  {
    id: "rainbow-hop",
    title: "Rainbow Hop",
    semitones: [0, 4, 7, 12, 7, 4, 0],
    description: "Playful little jumps from low to high and back!",
  },
  {
    id: "sparkle-glide",
    title: "Starlight Glide",
    semitones: [0, 7, 12, 7, 0],
    description: "Fun big swoops for when you feel like singing loud.",
  },
];
