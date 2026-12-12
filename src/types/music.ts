export type ScaleType = "happy" | "soft" | "sweet" | "dreamy";

export type InstrumentTimbre = "musicbox" | "piano" | "harp" | "glow";

export type PlayMode = "melody" | "chords";

export type StageActivity =
  | "music"
  | "starcatcher"
  | "bubbles"
  | "memory"
  | "doodle";

export type EffectTheme = "stardust" | "aurora" | "blossom";

export type DoodleBrush = "rainbow" | "blossom" | "gold";

export interface NoteZone {
  id: string;
  label: string;
  midi: number;
  freq: number;
  color: string;
  chordMidis?: number[];
}

export interface PitchReading {
  freq: number;
  clarity: number;
  rms: number;
  noteName: string;
  octave: number;
  cents: number;
  midiFloat: number;
  midiNearest: number;
}

export interface WarmupExercise {
  id: string;
  title: string;
  semitones: number[];
  description: string;
}

export interface RecordedTake {
  id: string;
  title: string;
  url: string;
  durationSec: number;
  createdAt: string;
}
