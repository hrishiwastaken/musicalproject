import React from "react";
import { NOTE_NAMES, SCALE_DEFINITIONS } from "../audio/musicTheory";
import {
  DoodleBrush,
  EffectTheme,
  InstrumentTimbre,
  PlayMode,
  ScaleType,
  StageActivity,
} from "../types/music";

interface StageControlsProps {
  activity: StageActivity;
  onActivityChange: (activity: StageActivity) => void;
  playMode: PlayMode;
  onPlayModeChange: (mode: PlayMode) => void;
  timbre: InstrumentTimbre;
  onTimbreChange: (timbre: InstrumentTimbre) => void;
  rootIndex: number;
  onRootChange: (idx: number) => void;
  octave: number;
  onOctaveChange: (oct: number) => void;
  scale: ScaleType;
  onScaleChange: (scale: ScaleType) => void;
  effectTheme: EffectTheme;
  onEffectThemeChange: (theme: EffectTheme) => void;
  doodleBrush: DoodleBrush;
  onDoodleBrushChange: (brush: DoodleBrush) => void;
}

const ACTIVITIES: Array<{ id: StageActivity; label: string }> = [
  { id: "music", label: "Play Music" },
  { id: "starcatcher", label: "Star Catcher" },
  { id: "bubbles", label: "Bubble Pop" },
  { id: "memory", label: "Memory Echo" },
  { id: "doodle", label: "Air Doodle" },
];

const TIMBRES: Array<{ id: InstrumentTimbre; label: string }> = [
  { id: "musicbox", label: "Music Box" },
  { id: "piano", label: "Cozy Piano" },
  { id: "harp", label: "Dreamy Harp" },
  { id: "glow", label: "Soft Glow" },
];

const EFFECTS: Array<{ id: EffectTheme; label: string }> = [
  { id: "stardust", label: "Sparkles & Notes" },
  { id: "aurora", label: "Rainbow Trails" },
  { id: "blossom", label: "Petals & Hearts" },
];

const BRUSHES: Array<{ id: DoodleBrush; label: string }> = [
  { id: "rainbow", label: "Rainbow Ribbon" },
  { id: "blossom", label: "Pink Blossom" },
  { id: "gold", label: "Fairy Gold" },
];

export const StageControls: React.FC<StageControlsProps> = ({
  activity,
  onActivityChange,
  playMode,
  onPlayModeChange,
  timbre,
  onTimbreChange,
  rootIndex,
  onRootChange,
  octave,
  onOctaveChange,
  scale,
  onScaleChange,
  effectTheme,
  onEffectThemeChange,
  doodleBrush,
  onDoodleBrushChange,
}) => {
  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-[#E7DFD3] bg-white p-3.5 shadow-xs sm:p-4">
      {/* Activity Switcher — horizontally scrollable on small mobile, wrapping neatly on tablet/desktop */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <span className="text-xs font-semibold text-[#6E6275]">
          Choose What to Play
        </span>
        <div className="flex flex-wrap gap-1 rounded-xl bg-[#F4EFE7] p-1">
          {ACTIVITIES.map((act) => (
            <button
              key={act.id}
              type="button"
              onClick={() => onActivityChange(act.id)}
              className={`min-h-[40px] flex-1 rounded-lg px-3 py-1.5 text-xs font-semibold transition whitespace-nowrap sm:flex-initial sm:min-h-0 ${
                activity === act.id
                  ? "bg-white text-[#261E2B] shadow-xs"
                  : "text-[#6E6275] hover:text-[#261E2B]"
              }`}
            >
              {act.label}
            </button>
          ))}
        </div>
      </div>

      {/* Music Mode Options */}
      {activity === "music" && (
        <div className="grid grid-cols-1 gap-3 border-t border-[#E7DFD3] pt-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-semibold text-[#6E6275]">
              Buttons
            </span>
            <div className="flex rounded-xl bg-[#F4EFE7] p-1">
              <button
                type="button"
                onClick={() => onPlayModeChange("melody")}
                className={`min-h-[40px] flex-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition whitespace-nowrap sm:min-h-0 ${
                  playMode === "melody"
                    ? "bg-white text-[#261E2B] shadow-xs"
                    : "text-[#6E6275] hover:text-[#261E2B]"
                }`}
              >
                Single Notes
              </button>
              <button
                type="button"
                onClick={() => onPlayModeChange("chords")}
                className={`min-h-[40px] flex-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition whitespace-nowrap sm:min-h-0 ${
                  playMode === "chords"
                    ? "bg-white text-[#261E2B] shadow-xs"
                    : "text-[#6E6275] hover:text-[#261E2B]"
                }`}
              >
                Big Chords
              </button>
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="timbre-select"
              className="text-xs font-semibold text-[#6E6275]"
            >
              Sound
            </label>
            <select
              id="timbre-select"
              value={timbre}
              onChange={(e) =>
                onTimbreChange(e.target.value as InstrumentTimbre)
              }
              className="min-h-[44px] rounded-xl border border-[#E7DFD3] bg-[#FAF7F2] px-3 text-xs font-semibold text-[#261E2B] sm:h-9 sm:min-h-0"
            >
              {TIMBRES.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-semibold text-[#6E6275]">
              Mood &amp; Notes
            </span>
            <div className="flex items-center gap-1.5">
              <select
                aria-label="Starting Note"
                value={rootIndex}
                onChange={(e) => onRootChange(Number(e.target.value))}
                className="min-h-[44px] w-16 rounded-xl border border-[#E7DFD3] bg-[#FAF7F2] px-2 text-xs font-semibold text-[#261E2B] sm:h-9 sm:min-h-0"
              >
                {NOTE_NAMES.map((note, idx) => (
                  <option key={note} value={idx}>
                    {note}
                  </option>
                ))}
              </select>
              <select
                aria-label="Mood"
                value={scale}
                onChange={(e) => onScaleChange(e.target.value as ScaleType)}
                className="min-h-[44px] min-w-0 flex-1 rounded-xl border border-[#E7DFD3] bg-[#FAF7F2] px-2.5 text-xs font-semibold text-[#261E2B] sm:h-9 sm:min-h-0"
              >
                {Object.entries(SCALE_DEFINITIONS).map(([id, def]) => (
                  <option key={id} value={id}>
                    {def.label}
                  </option>
                ))}
              </select>
              <select
                aria-label="High or Low"
                value={octave}
                onChange={(e) => onOctaveChange(Number(e.target.value))}
                className="min-h-[44px] w-16 rounded-xl border border-[#E7DFD3] bg-[#FAF7F2] px-2 text-xs font-semibold text-[#261E2B] sm:h-9 sm:min-h-0"
              >
                <option value={3}>Low</option>
                <option value={4}>Mid</option>
                <option value={5}>High</option>
              </select>
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="effect-select"
              className="text-xs font-semibold text-[#6E6275]"
            >
              Sparkles
            </label>
            <select
              id="effect-select"
              value={effectTheme}
              onChange={(e) =>
                onEffectThemeChange(e.target.value as EffectTheme)
              }
              className="min-h-[44px] rounded-xl border border-[#E7DFD3] bg-[#FAF7F2] px-3 text-xs font-semibold text-[#261E2B] sm:h-9 sm:min-h-0"
            >
              {EFFECTS.map((ef) => (
                <option key={ef.id} value={ef.id}>
                  {ef.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      )}

      {/* Doodle Brush Options */}
      {activity === "doodle" && (
        <div className="flex flex-col gap-2 border-t border-[#E7DFD3] pt-3 sm:flex-row sm:items-center sm:justify-between">
          <span className="text-xs font-semibold text-[#6E6275]">
            Magic Brush Color
          </span>
          <div className="flex flex-wrap gap-2">
            {BRUSHES.map((b) => (
              <button
                key={b.id}
                type="button"
                onClick={() => onDoodleBrushChange(b.id)}
                className={`min-h-[40px] rounded-xl border px-3 py-1.5 text-xs font-semibold transition sm:min-h-0 ${
                  doodleBrush === b.id
                    ? "border-[#D9467A] bg-[#FFF5F8] text-[#9F204B]"
                    : "border-[#E7DFD3] bg-[#FAF7F2] text-[#6E6275] hover:text-[#261E2B]"
                }`}
              >
                {b.label}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
