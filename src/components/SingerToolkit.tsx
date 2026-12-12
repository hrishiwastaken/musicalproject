import React, { useEffect, useRef, useState } from "react";
import {
  CheckCircle2,
  Download,
  Mic,
  MicOff,
  Pause,
  Play,
  Radio,
  RotateCcw,
  Square,
  Trash2,
  Trophy,
  Volume2,
} from "lucide-react";
import {
  midiToLabel,
  NOTE_NAMES,
  WARMUP_EXERCISES,
} from "../audio/musicTheory";
import { soundEngine } from "../audio/soundEngine";
import {
  InstrumentTimbre,
  PitchReading,
  RecordedTake,
  WarmupExercise,
} from "../types/music";
import { CuteBuddy } from "./CuteBuddy";

export type ToolkitTab = "buddy" | "warmups" | "clips";

interface SingerToolkitProps {
  activeTab: ToolkitTab;
  onTabChange: (tab: ToolkitTab) => void;
  buddyMood: "cozy" | "singing" | "cheering";
  buddySpeech: string;
  bestStarScore: number;
  bestBubbleScore: number;
  bestMemoryRound: number;
  micActive: boolean;
  micError: string;
  onToggleMic: () => void;
  pitchReading: PitchReading | null;
  pitchHistory: Array<number | null>;
  vocalRange: { minMidi: number | null; maxMidi: number | null };
  onResetRange: () => void;
  timbre: InstrumentTimbre;
  isRecording: boolean;
  recordingSeconds: number;
  recordedTakes: RecordedTake[];
  onStartRecording: () => void;
  onStopRecording: () => void;
  onDeleteTake: (id: string) => void;
}

export const SingerToolkit: React.FC<SingerToolkitProps> = ({
  activeTab,
  onTabChange,
  buddyMood,
  buddySpeech,
  bestStarScore,
  bestBubbleScore,
  bestMemoryRound,
  micActive,
  micError,
  onToggleMic,
  pitchReading,
  pitchHistory,
  vocalRange,
  onResetRange,
  timbre,
  isRecording,
  recordingSeconds,
  recordedTakes,
  onStartRecording,
  onStopRecording,
  onDeleteTake,
}) => {
  const contourCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const [selectedExercise, setSelectedExercise] = useState<WarmupExercise>(
    WARMUP_EXERCISES[0]
  );
  const [warmupRootMidi, setWarmupRootMidi] = useState<number>(60);
  const [warmupSpeed, setWarmupSpeed] = useState<number>(88);
  const [autoStepUp, setAutoStepUp] = useState<boolean>(true);
  const [warmupRunning, setWarmupRunning] = useState<boolean>(false);
  const [warmupStepIdx, setWarmupStepIdx] = useState<number>(-1);
  const [warmupTargetMidi, setWarmupTargetMidi] = useState<number | null>(null);

  const [noteOctave, setNoteOctave] = useState<number>(4);
  const [humMidi, setHumMidi] = useState<number | null>(null);

  const [beatSpeed, setBeatSpeed] = useState<number>(88);
  const [beatRunning, setBeatRunning] = useState<boolean>(false);
  const [currentBeat, setCurrentBeat] = useState<number>(0);
  const tapTimesRef = useRef<number[]>([]);

  useEffect(() => {
    if (activeTab !== "buddy") return;
    const canvas = contourCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = canvas.clientWidth * dpr;
    const h = canvas.clientHeight * dpr;
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }

    ctx.clearRect(0, 0, w, h);

    const minMidi = 48;
    const maxMidi = 84;
    ctx.strokeStyle = "rgba(38, 30, 43, 0.07)";
    ctx.lineWidth = 1;
    [52, 60, 67, 72].forEach((m) => {
      const y = h - ((m - minMidi) / (maxMidi - minMidi)) * (h - 16 * dpr) - 8 * dpr;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    });

    if (pitchHistory.length < 2) return;

    ctx.beginPath();
    let started = false;
    pitchHistory.forEach((midiVal, i) => {
      if (midiVal === null) {
        started = false;
        return;
      }
      const x = (i / Math.max(1, pitchHistory.length - 1)) * w;
      const clamped = Math.max(minMidi, Math.min(maxMidi, midiVal));
      const y =
        h -
        ((clamped - minMidi) / (maxMidi - minMidi)) * (h - 16 * dpr) -
        8 * dpr;
      if (!started) {
        ctx.moveTo(x, y);
        started = true;
      } else {
        ctx.lineTo(x, y);
      }
    });
    ctx.strokeStyle = "#D9467A";
    ctx.lineWidth = 3 * dpr;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.stroke();
  }, [pitchHistory, activeTab]);

  useEffect(() => {
    if (!warmupRunning) {
      setWarmupStepIdx(-1);
      setWarmupTargetMidi(null);
      return;
    }

    soundEngine.ensureContext();
    let step = 0;
    let currentRoot = warmupRootMidi;

    const triggerStep = () => {
      const semi = selectedExercise.semitones[step];
      const target = currentRoot + semi;
      setWarmupStepIdx(step);
      setWarmupTargetMidi(target);
      soundEngine.playNote(target, timbre === "glow" ? "piano" : timbre, 0.75, 0.75);

      step += 1;
      if (step >= selectedExercise.semitones.length) {
        step = 0;
        if (autoStepUp) {
          currentRoot = currentRoot >= 72 ? 55 : currentRoot + 1;
          setWarmupRootMidi(currentRoot);
        }
      }
    };

    triggerStep();
    const id = window.setInterval(
      triggerStep,
      Math.round((60 / warmupSpeed) * 1000)
    );
    return () => window.clearInterval(id);
  }, [warmupRunning, selectedExercise, warmupSpeed, autoStepUp, timbre]);

  useEffect(() => {
    if (!beatRunning) {
      setCurrentBeat(0);
      return;
    }
    soundEngine.ensureContext();
    let beat = 0;
    const tick = () => {
      const b = (beat % 4) + 1;
      setCurrentBeat(b);
      soundEngine.playClick(b === 1);
      beat += 1;
    };
    tick();
    const id = window.setInterval(tick, Math.round((60 / beatSpeed) * 1000));
    return () => window.clearInterval(id);
  }, [beatRunning, beatSpeed]);

  useEffect(() => {
    return () => {
      soundEngine.stopDrone();
    };
  }, []);

  const handleTapBeat = () => {
    const now = performance.now();
    const taps = tapTimesRef.current.filter((t) => now - t < 2500);
    taps.push(now);
    tapTimesRef.current = taps;
    if (taps.length >= 2) {
      const intervals = [];
      for (let i = 1; i < taps.length; i++) {
        intervals.push(taps[i] - taps[i - 1]);
      }
      const avgMs = intervals.reduce((a, b) => a + b, 0) / intervals.length;
      setBeatSpeed(Math.max(50, Math.min(160, Math.round(60000 / avgMs))));
    }
  };

  const handleToggleHum = (midi: number) => {
    soundEngine.ensureContext();
    if (humMidi === midi) {
      soundEngine.stopDrone();
      setHumMidi(null);
    } else {
      const freq = 440 * Math.pow(2, (midi - 69) / 12);
      soundEngine.startDrone(freq);
      setHumMidi(midi);
    }
  };

  const handleTapNote = (midi: number) => {
    soundEngine.ensureContext();
    soundEngine.playNote(midi, "piano", 0.8, 1.4);
  };

  const isSpotOn = pitchReading !== null && Math.abs(pitchReading.cents) <= 14;
  const friendlyHint = (() => {
    if (!micActive) return "Tap Listen to sing with me";
    if (!pitchReading) return "Waiting for your voice...";
    if (isSpotOn) return "Spot on!";
    return pitchReading.cents > 0 ? "Tiny bit high" : "Tiny bit low";
  })();

  const warmupMatch = (() => {
    if (!warmupRunning || warmupTargetMidi === null) return null;
    if (!micActive) return "Turn on Listen if you want feedback";
    if (!pitchReading) return "Sing along with the notes...";
    const diff = Math.abs(pitchReading.midiNearest - warmupTargetMidi);
    const octaveSame =
      Math.abs((pitchReading.midiNearest - warmupTargetMidi) % 12) === 0;
    if ((diff === 0 || octaveSame) && Math.abs(pitchReading.cents) <= 24) {
      return "matched";
    }
    return `Singing ${pitchReading.noteName}${pitchReading.octave}`;
  })();

  const speedWord = (bpm: number) =>
    bpm < 78 ? "Slow" : bpm < 110 ? "Comfy" : "Bouncy";

  return (
    <aside className="flex flex-col rounded-2xl border border-[#E7DFD3] bg-white shadow-xs">
      <div className="border-b border-[#E7DFD3] p-4">
        <CuteBuddy mood={buddyMood} speech={buddySpeech} />
      </div>

      {/* Tabs with mobile 44px touch targets */}
      <div className="border-b border-[#E7DFD3] p-3">
        <div className="flex rounded-xl bg-[#F4EFE7] p-1">
          <button
            type="button"
            onClick={() => onTabChange("buddy")}
            className={`min-h-[40px] flex-1 rounded-lg px-2 py-2 text-xs font-semibold transition whitespace-nowrap sm:min-h-0 ${
              activeTab === "buddy"
                ? "bg-white text-[#261E2B] shadow-xs"
                : "text-[#6E6275] hover:text-[#261E2B]"
            }`}
          >
            Sing &amp; Scores
          </button>
          <button
            type="button"
            onClick={() => onTabChange("warmups")}
            className={`min-h-[40px] flex-1 rounded-lg px-2 py-2 text-xs font-semibold transition whitespace-nowrap sm:min-h-0 ${
              activeTab === "warmups"
                ? "bg-white text-[#261E2B] shadow-xs"
                : "text-[#6E6275] hover:text-[#261E2B]"
            }`}
          >
            Warm-Up Play
          </button>
          <button
            type="button"
            onClick={() => onTabChange("clips")}
            className={`min-h-[40px] flex-1 rounded-lg px-2 py-2 text-xs font-semibold transition whitespace-nowrap sm:min-h-0 ${
              activeTab === "clips"
                ? "bg-white text-[#261E2B] shadow-xs"
                : "text-[#6E6275] hover:text-[#261E2B]"
            }`}
          >
            Notes &amp; Clips
          </button>
        </div>
      </div>

      <div className="flex flex-1 flex-col gap-4 p-4">
        {activeTab === "buddy" && (
          <>
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-[#261E2B]">
                  Sing-Along Helper
                </h2>
                <p className="text-xs text-[#6E6275]">
                  Shows what note you&apos;re singing while you play.
                </p>
              </div>
              <button
                type="button"
                onClick={onToggleMic}
                className={`flex min-h-[44px] items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition whitespace-nowrap sm:min-h-0 ${
                  micActive
                    ? "bg-[#261E2B] text-white hover:bg-[#3A2F42]"
                    : "bg-[#D9467A] text-white hover:bg-[#BE3566]"
                }`}
              >
                {micActive ? (
                  <>
                    <MicOff className="h-3.5 w-3.5" />
                    Pause Mic
                  </>
                ) : (
                  <>
                    <Mic className="h-3.5 w-3.5" />
                    Listen
                  </>
                )}
              </button>
            </div>

            {micError && (
              <div className="rounded-xl border border-[#F3D2DB] bg-[#FFF5F8] px-3 py-2 text-xs text-[#9F204B]">
                {micError}
              </div>
            )}

            <div className="rounded-xl border border-[#E7DFD3] bg-[#FAF7F2] p-4">
              <div className="flex items-center justify-between">
                <span className="font-display text-4xl font-bold text-[#261E2B] tabular-nums">
                  {pitchReading
                    ? `${pitchReading.noteName}${pitchReading.octave}`
                    : "--"}
                </span>

                <span
                  className={`flex items-center gap-1 text-xs font-semibold ${
                    isSpotOn ? "text-[#0F9D76]" : "text-[#6E6275]"
                  }`}
                >
                  {isSpotOn && <CheckCircle2 className="h-3.5 w-3.5" />}
                  {friendlyHint}
                </span>
              </div>

              <div className="relative mt-4 h-3 w-full overflow-hidden rounded-full bg-[#E7DFD3]">
                <div
                  className="absolute top-0 bottom-0 left-1/2 w-12 -translate-x-1/2 bg-[#0F9D76]/25"
                  aria-hidden="true"
                />
                {pitchReading && (
                  <div
                    className={`absolute top-0 bottom-0 w-3.5 -translate-x-1/2 rounded-full transition-transform duration-75 ${
                      isSpotOn ? "bg-[#0F9D76]" : "bg-[#D9467A]"
                    }`}
                    style={{
                      left: `${Math.max(
                        5,
                        Math.min(95, 50 + (pitchReading.cents / 50) * 45)
                      )}%`,
                    }}
                  />
                )}
              </div>
              <div className="mt-1.5 flex justify-between text-[11px] text-[#6E6275]">
                <span>Lower</span>
                <span>Just right</span>
                <span>Higher</span>
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold text-[#6E6275]">
                Your Voice Ribbon
              </span>
              <div className="overflow-hidden rounded-xl border border-[#E7DFD3] bg-[#FAF7F2]">
                <canvas ref={contourCanvasRef} className="block h-24 w-full" />
              </div>
            </div>

            <div className="flex items-center justify-between rounded-xl border border-[#E7DFD3] bg-[#FAF7F2] px-4 py-3">
              <div>
                <div className="text-xs font-semibold text-[#6E6275]">
                  Lowest to Highest Note
                </div>
                <div className="mt-0.5 font-mono text-sm font-semibold text-[#261E2B] tabular-nums">
                  {vocalRange.minMidi !== null && vocalRange.maxMidi !== null
                    ? `${midiToLabel(vocalRange.minMidi).full} to ${
                        midiToLabel(vocalRange.maxMidi).full
                      }`
                    : "Sing a few notes to see"}
                </div>
              </div>
              <button
                type="button"
                onClick={onResetRange}
                className="flex min-h-[40px] items-center gap-1 rounded-lg border border-[#E7DFD3] bg-white px-3 py-1.5 text-xs font-medium text-[#6E6275] hover:text-[#261E2B] sm:min-h-0"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Clear
              </button>
            </div>

            {/* Best Game Scores */}
            <div className="grid grid-cols-3 gap-2">
              <div className="flex flex-col gap-1 rounded-xl border border-[#E7DFD3] bg-[#FAF7F2] p-2.5">
                <div className="flex items-center gap-1 text-[11px] text-[#6E6275]">
                  <Trophy className="h-3.5 w-3.5 shrink-0 text-[#F59E0B]" />
                  <span className="truncate">Stars</span>
                </div>
                <div className="font-mono text-sm font-semibold text-[#261E2B] tabular-nums">
                  {bestStarScore}
                </div>
              </div>
              <div className="flex flex-col gap-1 rounded-xl border border-[#E7DFD3] bg-[#FAF7F2] p-2.5">
                <div className="flex items-center gap-1 text-[11px] text-[#6E6275]">
                  <Trophy className="h-3.5 w-3.5 shrink-0 text-[#D9467A]" />
                  <span className="truncate">Bubbles</span>
                </div>
                <div className="font-mono text-sm font-semibold text-[#261E2B] tabular-nums">
                  {bestBubbleScore}
                </div>
              </div>
              <div className="flex flex-col gap-1 rounded-xl border border-[#E7DFD3] bg-[#FAF7F2] p-2.5">
                <div className="flex items-center gap-1 text-[11px] text-[#6E6275]">
                  <Trophy className="h-3.5 w-3.5 shrink-0 text-[#0EA5E9]" />
                  <span className="truncate">Memory</span>
                </div>
                <div className="font-mono text-sm font-semibold text-[#261E2B] tabular-nums">
                  Rd {bestMemoryRound}
                </div>
              </div>
            </div>
          </>
        )}

        {activeTab === "warmups" && (
          <>
            <div>
              <h2 className="text-base font-semibold text-[#261E2B]">
                Easy Warm-Up Game
              </h2>
              <p className="text-xs text-[#6E6275]">
                Follow the little notes at your own comfy speed.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-2">
              {WARMUP_EXERCISES.map((ex) => {
                const active = selectedExercise.id === ex.id;
                return (
                  <button
                    key={ex.id}
                    type="button"
                    onClick={() => {
                      setWarmupRunning(false);
                      setSelectedExercise(ex);
                    }}
                    className={`flex min-h-[48px] flex-col items-start rounded-xl border p-3 text-left transition ${
                      active
                        ? "border-[#D9467A] bg-[#FFF5F8]"
                        : "border-[#E7DFD3] bg-[#FAF7F2] hover:bg-[#F4EFE7]"
                    }`}
                  >
                    <span className="text-sm font-semibold text-[#261E2B]">
                      {ex.title}
                    </span>
                    <span className="mt-0.5 text-xs text-[#6E6275]">
                      {ex.description}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-2 gap-3 rounded-xl border border-[#E7DFD3] bg-[#FAF7F2] p-3.5">
              <div className="flex flex-col gap-1">
                <label
                  htmlFor="warmup-start"
                  className="text-xs font-semibold text-[#6E6275]"
                >
                  Start On
                </label>
                <select
                  id="warmup-start"
                  value={warmupRootMidi}
                  onChange={(e) => setWarmupRootMidi(Number(e.target.value))}
                  className="min-h-[44px] rounded-lg border border-[#E7DFD3] bg-white px-2.5 text-xs font-semibold text-[#261E2B] sm:h-9 sm:min-h-0"
                >
                  {Array.from({ length: 18 }, (_, i) => 50 + i).map((m) => (
                    <option key={m} value={m}>
                      {midiToLabel(m).full}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-col gap-1">
                <label
                  htmlFor="warmup-speed"
                  className="text-xs font-semibold text-[#6E6275]"
                >
                  Pace: {speedWord(warmupSpeed)}
                </label>
                <input
                  id="warmup-speed"
                  type="range"
                  min={60}
                  max={130}
                  value={warmupSpeed}
                  onChange={(e) => setWarmupSpeed(Number(e.target.value))}
                  className="mt-2 h-6 accent-[#D9467A]"
                />
              </div>

              <label className="col-span-2 flex min-h-[40px] cursor-pointer items-center gap-2 text-xs font-medium text-[#261E2B]">
                <input
                  type="checkbox"
                  checked={autoStepUp}
                  onChange={(e) => setAutoStepUp(e.target.checked)}
                  className="h-4 w-4 rounded accent-[#D9467A]"
                />
                Go a little higher after each round
              </label>
            </div>

            <div className="rounded-xl border border-[#E7DFD3] bg-[#FAF7F2] p-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-xs text-[#6E6275]">Next Note</div>
                  <div className="font-display text-2xl font-bold text-[#261E2B]">
                    {warmupTargetMidi !== null
                      ? midiToLabel(warmupTargetMidi).full
                      : midiToLabel(warmupRootMidi).full}
                  </div>
                </div>
                <div className="text-right text-xs font-semibold">
                  {warmupMatch === "matched" ? (
                    <span className="inline-flex items-center gap-1 text-[#0F9D76]">
                      <CheckCircle2 className="h-4 w-4" />
                      Got it!
                    </span>
                  ) : (
                    <span className="text-[#6E6275]">
                      {warmupMatch ?? "Press Go to start"}
                    </span>
                  )}
                </div>
              </div>

              <div className="mt-3 flex gap-1">
                {selectedExercise.semitones.map((semi, idx) => {
                  const active = warmupStepIdx === idx;
                  return (
                    <div
                      key={`${idx}-${semi}`}
                      className={`flex h-8 flex-1 items-center justify-center rounded-lg font-mono text-xs font-semibold transition ${
                        active
                          ? "bg-[#D9467A] text-white"
                          : "border border-[#E7DFD3] bg-white text-[#6E6275]"
                      }`}
                    >
                      {midiToLabel(warmupRootMidi + semi).noteName}
                    </div>
                  );
                })}
              </div>
            </div>

            <button
              type="button"
              onClick={() => setWarmupRunning((r) => !r)}
              className={`flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-white transition ${
                warmupRunning
                  ? "bg-[#261E2B] hover:bg-[#3A2F42]"
                  : "bg-[#D9467A] hover:bg-[#BE3566]"
              }`}
            >
              {warmupRunning ? (
                <>
                  <Pause className="h-4 w-4" />
                  Take a Breather
                </>
              ) : (
                <>
                  <Play className="h-4 w-4" />
                  Let&apos;s Warm Up
                </>
              )}
            </button>
          </>
        )}

        {activeTab === "clips" && (
          <>
            <div className="flex flex-col gap-2.5">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-base font-semibold text-[#261E2B]">
                    Quick Starting Notes
                  </h2>
                  <p className="text-xs text-[#6E6275]">
                    Tap a note to hear it, or tap the wave icon for a cozy hum.
                  </p>
                </div>
                <select
                  aria-label="Note High or Low"
                  value={noteOctave}
                  onChange={(e) => setNoteOctave(Number(e.target.value))}
                  className="min-h-[40px] rounded-lg border border-[#E7DFD3] bg-[#FAF7F2] px-2.5 text-xs font-semibold text-[#261E2B] sm:h-8 sm:min-h-0"
                >
                  <option value={3}>Low</option>
                  <option value={4}>Mid</option>
                  <option value={5}>High</option>
                </select>
              </div>

              <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-4">
                {NOTE_NAMES.map((note, idx) => {
                  const midi = (noteOctave + 1) * 12 + idx;
                  const isHum = humMidi === midi;
                  return (
                    <div
                      key={note}
                      className={`flex min-h-[44px] items-center justify-between rounded-xl border px-2.5 py-1.5 sm:min-h-0 ${
                        isHum
                          ? "border-[#D9467A] bg-[#FFF5F8]"
                          : "border-[#E7DFD3] bg-[#FAF7F2]"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => handleTapNote(midi)}
                        className="flex items-center gap-1 py-1 text-xs font-semibold text-[#261E2B] hover:text-[#D9467A]"
                      >
                        <Volume2 className="h-3 w-3 text-[#6E6275]" />
                        {note}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleHum(midi)}
                        title={isHum ? "Stop cozy hum" : "Hold cozy hum"}
                        className={`rounded-md p-1.5 transition ${
                          isHum
                            ? "bg-[#D9467A] text-white"
                            : "text-[#6E6275] hover:bg-white hover:text-[#261E2B]"
                        }`}
                      >
                        <Radio className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-col gap-2.5 rounded-xl border border-[#E7DFD3] bg-[#FAF7F2] p-3.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#261E2B]">
                  Steady Beat · {speedWord(beatSpeed)}
                </span>
                <div className="flex items-center gap-1.5">
                  {[1, 2, 3, 4].map((b) => (
                    <span
                      key={b}
                      className={`h-2.5 w-2.5 rounded-full transition ${
                        beatRunning && currentBeat === b
                          ? b === 1
                            ? "bg-[#D9467A]"
                            : "bg-[#F59E0B]"
                          : "bg-[#E7DFD3]"
                      }`}
                    />
                  ))}
                </div>
              </div>

              <input
                type="range"
                min={50}
                max={160}
                value={beatSpeed}
                onChange={(e) => setBeatSpeed(Number(e.target.value))}
                aria-label="Beat speed"
                className="h-6 accent-[#D9467A]"
              />

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setBeatRunning((m) => !m)}
                  className={`flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-white transition sm:min-h-0 ${
                    beatRunning
                      ? "bg-[#261E2B] hover:bg-[#3A2F42]"
                      : "bg-[#D9467A] hover:bg-[#BE3566]"
                  }`}
                >
                  {beatRunning ? (
                    <>
                      <Square className="h-3 w-3" />
                      Stop Beat
                    </>
                  ) : (
                    <>
                      <Play className="h-3 w-3" />
                      Start Beat
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={handleTapBeat}
                  className="min-h-[44px] rounded-lg border border-[#E7DFD3] bg-white px-3 py-1.5 text-xs font-semibold text-[#261E2B] hover:bg-[#F4EFE7] sm:min-h-0"
                >
                  Tap Speed
                </button>
              </div>
            </div>

            <div className="flex flex-col gap-2.5 rounded-xl border border-[#E7DFD3] bg-[#FAF7F2] p-3.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-semibold text-[#261E2B]">
                    Save a Song Clip
                  </div>
                  <div className="text-[11px] text-[#6E6275]">
                    Record a quick hum, chorus, or melody idea.
                  </div>
                </div>
                {isRecording ? (
                  <button
                    type="button"
                    onClick={onStopRecording}
                    className="flex min-h-[44px] items-center gap-1.5 rounded-lg bg-[#DC2626] px-3 py-1.5 text-xs font-semibold text-white tabular-nums sm:min-h-0"
                  >
                    <Square className="h-3 w-3" />
                    Stop ({recordingSeconds}s)
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onStartRecording}
                    className="flex min-h-[44px] items-center gap-1.5 rounded-lg bg-[#D9467A] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#BE3566] sm:min-h-0"
                  >
                    <Mic className="h-3.5 w-3.5" />
                    Record
                  </button>
                )}
              </div>

              {recordedTakes.length === 0 ? (
                <p className="text-xs text-[#6E6275]">
                  No clips saved yet — tap Record whenever inspiration hits.
                </p>
              ) : (
                <div className="flex max-h-40 flex-col gap-2 overflow-y-auto pr-1">
                  {recordedTakes.map((take) => (
                    <div
                      key={take.id}
                      className="flex flex-col gap-1.5 rounded-lg border border-[#E7DFD3] bg-white p-2.5"
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-[#261E2B]">
                          {take.title}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-[11px] text-[#6E6275] tabular-nums">
                            {take.durationSec}s · {take.createdAt}
                          </span>
                          <a
                            href={take.url}
                            download={`${take.title.replace(/\s+/g, "-").toLowerCase()}.webm`}
                            title="Download clip"
                            className="rounded p-1 text-[#6E6275] hover:bg-[#FAF7F2] hover:text-[#261E2B]"
                          >
                            <Download className="h-3.5 w-3.5" />
                          </a>
                          <button
                            type="button"
                            onClick={() => onDeleteTake(take.id)}
                            title="Delete clip"
                            className="rounded p-1 text-[#6E6275] hover:bg-[#FFF5F8] hover:text-[#DC2626]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                      <audio controls src={take.url} className="h-8 w-full" />
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </aside>
  );
};
