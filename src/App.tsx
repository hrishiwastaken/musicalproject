import React, { useEffect, useMemo, useRef, useState } from "react";
import { Flame, Gamepad2, Mic, MicOff, Music2, Sparkles } from "lucide-react";
import { buildStageZones } from "./audio/musicTheory";
import { detectPitch } from "./audio/pitchDetector";
import { SingerToolkit, ToolkitTab } from "./components/SingerToolkit";
import { StageCanvas } from "./components/StageCanvas";
import { StageControls } from "./components/StageControls";
import {
  DoodleBrush,
  EffectTheme,
  InstrumentTimbre,
  NoteZone,
  PitchReading,
  PlayMode,
  RecordedTake,
  ScaleType,
  StageActivity,
} from "./types/music";

function loadSavedRange(): { minMidi: number | null; maxMidi: number | null } {
  try {
    const raw = localStorage.getItem("songbird_vocal_range");
    if (raw) return JSON.parse(raw);
  } catch {
    // ignore
  }
  return { minMidi: null, maxMidi: null };
}

function loadSavedScore(key: string): number {
  try {
    const raw = localStorage.getItem(key);
    return raw ? Number(raw) || 0 : 0;
  } catch {
    return 0;
  }
}

export const App: React.FC = () => {
  // Stage & game state
  const [activity, setActivity] = useState<StageActivity>("music");
  const [playMode, setPlayMode] = useState<PlayMode>("melody");
  const [timbre, setTimbre] = useState<InstrumentTimbre>("musicbox");
  const [rootIndex, setRootIndex] = useState<number>(0);
  const [octave, setOctave] = useState<number>(4);
  const [scale, setScale] = useState<ScaleType>("happy");
  const [effectTheme, setEffectTheme] = useState<EffectTheme>("stardust");
  const [doodleBrush, setDoodleBrush] = useState<DoodleBrush>("rainbow");

  // Toolkit tab
  const [toolkitTab, setToolkitTab] = useState<ToolkitTab>("buddy");

  // Mobile bottom nav state
  const [mobileSection, setMobileSection] = useState<"stage" | "toolkit">(
    "stage"
  );

  // Cute Buddy mascot state
  const [buddySpeech, setBuddySpeech] = useState<string>(
    "Tap, use keys, or wave your hands to play!"
  );
  const [buddyCheerActive, setBuddyCheerActive] = useState(false);
  const cheerTimeoutRef = useRef<number | null>(null);

  // Best game scores
  const [bestStarScore, setBestStarScore] = useState<number>(() =>
    loadSavedScore("songbird_best_stars")
  );
  const [bestBubbleScore, setBestBubbleScore] = useState<number>(() =>
    loadSavedScore("songbird_best_bubbles")
  );
  const [bestMemoryRound, setBestMemoryRound] = useState<number>(() =>
    loadSavedScore("songbird_best_memory")
  );
  const currentRunScoreRef = useRef<number>(0);

  // Mic + pitch tracking
  const [micActive, setMicActive] = useState(false);
  const [micError, setMicError] = useState("");
  const [pitchReading, setPitchReading] = useState<PitchReading | null>(null);
  const [pitchHistory, setPitchHistory] = useState<Array<number | null>>([]);
  const [vocalRange, setVocalRange] = useState(loadSavedRange);

  // Take Recorder
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [recordedTakes, setRecordedTakes] = useState<RecordedTake[]>([]);

  const micStreamRef = useRef<MediaStream | null>(null);
  const micCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const recChunksRef = useRef<Blob[]>([]);
  const recStartRef = useRef<number>(0);

  const stageSectionRef = useRef<HTMLDivElement | null>(null);
  const toolkitSectionRef = useRef<HTMLDivElement | null>(null);

  const zones = useMemo(
    () => buildStageZones(rootIndex, octave, scale, playMode),
    [rootIndex, octave, scale, playMode]
  );

  useEffect(() => {
    currentRunScoreRef.current = 0;
    if (activity === "starcatcher") {
      setBuddySpeech("Catch falling stars with your basket or finger!");
    } else if (activity === "bubbles") {
      setBuddySpeech("Pop floating bubbles with taps, Space, or hands!");
    } else if (activity === "memory") {
      setBuddySpeech("Watch the glowing petals, then repeat the tune!");
    } else if (activity === "doodle") {
      setBuddySpeech("Draw glowing ribbons and drop cute stickers!");
    } else {
      setBuddySpeech("Play pretty notes or sing along!");
    }
  }, [activity]);

  const triggerCheer = (message: string) => {
    setBuddySpeech(message);
    setBuddyCheerActive(true);
    if (cheerTimeoutRef.current !== null) {
      window.clearTimeout(cheerTimeoutRef.current);
    }
    cheerTimeoutRef.current = window.setTimeout(() => {
      setBuddyCheerActive(false);
    }, 1100);
  };

  const stopMic = () => {
    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((t) => t.stop());
      micStreamRef.current = null;
    }
    if (micCtxRef.current) {
      void micCtxRef.current.close();
      micCtxRef.current = null;
    }
    analyserRef.current = null;
    setMicActive(false);
    setPitchReading(null);
  };

  const startMic = async (): Promise<MediaStream | null> => {
    setMicError("");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: false,
        },
        video: false,
      });
      micStreamRef.current = stream;

      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      const ctx = new AudioCtx();
      micCtxRef.current = ctx;

      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 2048;
      source.connect(analyser);
      analyserRef.current = analyser;

      setMicActive(true);
      setBuddySpeech("Ooh, I'm listening! Sing whenever you're ready.");
      return stream;
    } catch (err) {
      setMicError(
        err instanceof Error
          ? err.message
          : "Mic permission was turned off or unavailable."
      );
      setMicActive(false);
      return null;
    }
  };

  const handleToggleMic = () => {
    if (micActive) stopMic();
    else void startMic();
  };

  useEffect(() => {
    if (!micActive) return;

    const buffer = new Float32Array(2048);
    let steadyCount = 0;

    const id = window.setInterval(() => {
      const analyser = analyserRef.current;
      const ctx = micCtxRef.current;
      if (!analyser || !ctx) return;

      analyser.getFloatTimeDomainData(buffer);
      const reading = detectPitch(buffer, ctx.sampleRate);
      setPitchReading(reading);

      setPitchHistory((prev) => {
        const next = [...prev, reading ? reading.midiFloat : null];
        return next.length > 90 ? next.slice(next.length - 90) : next;
      });

      if (reading && reading.clarity > 0.88) {
        steadyCount += 1;
        if (steadyCount >= 2) {
          setVocalRange((prev) => {
            const nextMin =
              prev.minMidi === null
                ? reading.midiNearest
                : Math.min(prev.minMidi, reading.midiNearest);
            const nextMax =
              prev.maxMidi === null
                ? reading.midiNearest
                : Math.max(prev.maxMidi, reading.midiNearest);
            if (nextMin !== prev.minMidi || nextMax !== prev.maxMidi) {
              const updated = { minMidi: nextMin, maxMidi: nextMax };
              try {
                localStorage.setItem(
                  "songbird_vocal_range",
                  JSON.stringify(updated)
                );
              } catch {
                // ignore
              }
              return updated;
            }
            return prev;
          });
        }
      } else {
        steadyCount = 0;
      }
    }, 65);

    return () => window.clearInterval(id);
  }, [micActive]);

  useEffect(() => {
    if (!isRecording) {
      setRecordingSeconds(0);
      return;
    }
    const id = window.setInterval(() => {
      setRecordingSeconds(
        Math.floor((performance.now() - recStartRef.current) / 1000)
      );
    }, 250);
    return () => window.clearInterval(id);
  }, [isRecording]);

  useEffect(() => {
    return () => {
      stopMic();
      if (cheerTimeoutRef.current !== null) {
        window.clearTimeout(cheerTimeoutRef.current);
      }
    };
  }, []);

  const handleStartRecording = async () => {
    let stream = micStreamRef.current;
    if (!stream) stream = await startMic();
    if (!stream) return;

    try {
      recChunksRef.current = [];
      const recorder = new MediaRecorder(stream);
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) recChunksRef.current.push(e.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(recChunksRef.current, { type: "audio/webm" });
        const url = URL.createObjectURL(blob);
        const durationSec = Math.max(
          1,
          Math.round((performance.now() - recStartRef.current) / 1000)
        );
        const now = new Date();
        setRecordedTakes((prev) => [
          {
            id: `take-${Date.now()}`,
            title: `Song Clip ${prev.length + 1}`,
            url,
            durationSec,
            createdAt: now.toLocaleTimeString([], {
              hour: "2-digit",
              minute: "2-digit",
            }),
          },
          ...prev,
        ]);
      };
      recStartRef.current = performance.now();
      recorder.start();
      recorderRef.current = recorder;
      setIsRecording(true);
    } catch {
      setMicError("Clip recording isn't supported in this browser.");
    }
  };

  const handleStopRecording = () => {
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      recorderRef.current.stop();
    }
    setIsRecording(false);
  };

  const handleDeleteTake = (id: string) => {
    setRecordedTakes((prev) => {
      const target = prev.find((t) => t.id === id);
      if (target) URL.revokeObjectURL(target.url);
      return prev.filter((t) => t.id !== id);
    });
  };

  const handleResetRange = () => {
    setVocalRange({ minMidi: null, maxMidi: null });
    try {
      localStorage.removeItem("songbird_vocal_range");
    } catch {
      // ignore
    }
  };

  const handleNoteTriggered = (zone: NoteZone) => {
    triggerCheer(`Ooh, ${zone.label}!`);
  };

  const handleGameEvent = (event: {
    activity: StageActivity;
    points: number;
    combo: number;
    cheer: string;
    absoluteScore?: number;
  }) => {
    currentRunScoreRef.current += event.points;
    if (event.activity === "starcatcher") {
      const val = event.absoluteScore ?? currentRunScoreRef.current;
      if (val > bestStarScore) {
        setBestStarScore(val);
        try {
          localStorage.setItem("songbird_best_stars", String(val));
        } catch {
          // ignore
        }
      }
    } else if (event.activity === "bubbles") {
      const val = event.absoluteScore ?? currentRunScoreRef.current;
      if (val > bestBubbleScore) {
        setBestBubbleScore(val);
        try {
          localStorage.setItem("songbird_best_bubbles", String(val));
        } catch {
          // ignore
        }
      }
    } else if (event.activity === "memory") {
      const rd = event.absoluteScore ?? 0;
      if (rd > bestMemoryRound) {
        setBestMemoryRound(rd);
        try {
          localStorage.setItem("songbird_best_memory", String(rd));
        } catch {
          // ignore
        }
      }
    }

    triggerCheer(
      event.combo > 2 ? `${event.cheer} (${event.combo} in a row!)` : event.cheer
    );
  };

  const handleMobileNav = (target: "stage" | ToolkitTab) => {
    if (target === "stage") {
      setMobileSection("stage");
      stageSectionRef.current?.scrollIntoView({ behavior: "smooth" });
    } else {
      setMobileSection("toolkit");
      setToolkitTab(target);
      toolkitSectionRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  };

  const buddyMood: "cozy" | "singing" | "cheering" = buddyCheerActive
    ? "cheering"
    : pitchReading
    ? "singing"
    : "cozy";

  return (
    <div className="min-h-screen bg-[#FAF7F2] text-[#261E2B]">
      {/* Strict 3-Zone Top Bar */}
      <header className="border-b border-[#E7DFD3] bg-[#FAF7F2]">
        <div className="mx-auto flex max-w-[1360px] items-center justify-between gap-4 px-4 py-3.5 sm:gap-8 sm:px-6 sm:py-4">
          <a
            href="#stage"
            className="font-display text-xl font-bold tracking-tight text-[#261E2B] whitespace-nowrap shrink-0"
          >
            Songbird
          </a>

          <nav className="hidden items-center gap-6 text-sm font-medium text-[#6E6275] md:flex">
            <button
              type="button"
              onClick={() => setActivity("music")}
              className={`transition-colors hover:text-[#261E2B] whitespace-nowrap shrink-0 ${
                activity === "music" ? "font-semibold text-[#261E2B]" : ""
              }`}
            >
              Play Music
            </button>
            <button
              type="button"
              onClick={() => setActivity("starcatcher")}
              className={`transition-colors hover:text-[#261E2B] whitespace-nowrap shrink-0 ${
                activity === "starcatcher" ? "font-semibold text-[#261E2B]" : ""
              }`}
            >
              Star Catcher
            </button>
            <button
              type="button"
              onClick={() => setActivity("bubbles")}
              className={`transition-colors hover:text-[#261E2B] whitespace-nowrap shrink-0 ${
                activity === "bubbles" ? "font-semibold text-[#261E2B]" : ""
              }`}
            >
              Bubble Pop
            </button>
            <button
              type="button"
              onClick={() => setActivity("memory")}
              className={`transition-colors hover:text-[#261E2B] whitespace-nowrap shrink-0 ${
                activity === "memory" ? "font-semibold text-[#261E2B]" : ""
              }`}
            >
              Memory Echo
            </button>
            <button
              type="button"
              onClick={() => setActivity("doodle")}
              className={`transition-colors hover:text-[#261E2B] whitespace-nowrap shrink-0 ${
                activity === "doodle" ? "font-semibold text-[#261E2B]" : ""
              }`}
            >
              Air Doodle
            </button>
          </nav>

          <button
            type="button"
            onClick={handleToggleMic}
            className={`flex min-h-[40px] items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold shadow-xs transition whitespace-nowrap shrink-0 sm:min-h-0 ${
              micActive
                ? "bg-[#261E2B] text-white hover:bg-[#3A2F42]"
                : "bg-[#D9467A] text-white hover:bg-[#BE3566]"
            }`}
          >
            {micActive ? (
              <>
                <MicOff className="h-3.5 w-3.5" />
                <span>Pause Mic</span>
              </>
            ) : (
              <>
                <Mic className="h-3.5 w-3.5" />
                <span>Listen to Voice</span>
              </>
            )}
          </button>
        </div>
      </header>

      {/* Main Two-Zone Responsive Play Space */}
      <main className="mx-auto max-w-[1360px] px-4 pt-4 pb-24 sm:px-6 sm:py-6">
        <div
          id="stage"
          className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12 lg:gap-6"
        >
          <div
            ref={stageSectionRef}
            className="flex flex-col gap-3.5 lg:col-span-7 xl:col-span-8"
          >
            <StageCanvas
              activity={activity}
              zones={zones}
              timbre={timbre}
              playMode={playMode}
              effectTheme={effectTheme}
              doodleBrush={doodleBrush}
              pitchReading={pitchReading}
              onNoteTriggered={handleNoteTriggered}
              onGameEvent={handleGameEvent}
            />

            <StageControls
              activity={activity}
              onActivityChange={setActivity}
              playMode={playMode}
              onPlayModeChange={setPlayMode}
              timbre={timbre}
              onTimbreChange={setTimbre}
              rootIndex={rootIndex}
              onRootChange={setRootIndex}
              octave={octave}
              onOctaveChange={setOctave}
              scale={scale}
              onScaleChange={setScale}
              effectTheme={effectTheme}
              onEffectThemeChange={setEffectTheme}
              doodleBrush={doodleBrush}
              onDoodleBrushChange={setDoodleBrush}
            />
          </div>

          <div
            ref={toolkitSectionRef}
            className="lg:col-span-5 xl:col-span-4"
          >
            <SingerToolkit
              activeTab={toolkitTab}
              onTabChange={setToolkitTab}
              buddyMood={buddyMood}
              buddySpeech={buddySpeech}
              bestStarScore={bestStarScore}
              bestBubbleScore={bestBubbleScore}
              bestMemoryRound={bestMemoryRound}
              micActive={micActive}
              micError={micError}
              onToggleMic={handleToggleMic}
              pitchReading={pitchReading}
              pitchHistory={pitchHistory}
              vocalRange={vocalRange}
              onResetRange={handleResetRange}
              timbre={timbre}
              isRecording={isRecording}
              recordingSeconds={recordingSeconds}
              recordedTakes={recordedTakes}
              onStartRecording={handleStartRecording}
              onStopRecording={handleStopRecording}
              onDeleteTake={handleDeleteTake}
            />
          </div>
        </div>
      </main>

      {/* Mobile Bottom Thumb Navigation Bar (under 15% height cap) */}
      <nav
        aria-label="Mobile Navigation"
        className="fixed right-0 bottom-0 left-0 z-40 grid h-14 grid-cols-4 border-t border-[#E7DFD3] bg-[#FAF7F2]/95 backdrop-blur-md md:hidden"
      >
        <button
          type="button"
          onClick={() => handleMobileNav("stage")}
          className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold ${
            mobileSection === "stage" ? "text-[#D9467A]" : "text-[#6E6275]"
          }`}
        >
          <Gamepad2 className="h-5 w-5" />
          <span>Play</span>
        </button>
        <button
          type="button"
          onClick={() => handleMobileNav("buddy")}
          className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold ${
            mobileSection === "toolkit" && toolkitTab === "buddy"
              ? "text-[#D9467A]"
              : "text-[#6E6275]"
          }`}
        >
          <Sparkles className="h-5 w-5" />
          <span>Sing</span>
        </button>
        <button
          type="button"
          onClick={() => handleMobileNav("warmups")}
          className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold ${
            mobileSection === "toolkit" && toolkitTab === "warmups"
              ? "text-[#D9467A]"
              : "text-[#6E6275]"
          }`}
        >
          <Flame className="h-5 w-5" />
          <span>Warm-Up</span>
        </button>
        <button
          type="button"
          onClick={() => handleMobileNav("clips")}
          className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold ${
            mobileSection === "toolkit" && toolkitTab === "clips"
              ? "text-[#D9467A]"
              : "text-[#6E6275]"
          }`}
        >
          <Music2 className="h-5 w-5" />
          <span>Clips</span>
        </button>
      </nav>
    </div>
  );
};

export default App;
