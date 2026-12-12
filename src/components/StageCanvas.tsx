import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Camera,
  CameraOff,
  Download,
  Eraser,
  Flower2,
  Hand,
  Heart,
  Keyboard,
  MousePointerClick,
  Music,
  Play,
  Sparkles,
  Star,
} from "lucide-react";
import giftCoverImg from "../assets/images/songbird_gift_cover_1797062719148.jpg";
import { soundEngine } from "../audio/soundEngine";
import {
  DoodleBrush,
  EffectTheme,
  InstrumentTimbre,
  NoteZone,
  PitchReading,
  PlayMode,
  StageActivity,
} from "../types/music";
import {
  extractTrackedHands,
  getHandLandmarker,
  HAND_CONNECTIONS,
  TrackedHand,
} from "../vision/handTracker";

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  decay: number;
  color: string;
  kind: "spark" | "note" | "petal" | "heart" | "ring" | "text";
  glyph?: string;
  rotation: number;
  vRot: number;
}

interface TrailPoint {
  x: number;
  y: number;
  color: string;
  life: number;
}

interface FallingStar {
  id: number;
  x: number;
  y: number;
  vy: number;
  size: number;
  color: string;
  shape: "star" | "heart" | "note";
  bonus: boolean;
  rotation: number;
  wobblePhase: number;
}

interface FloatingBubble {
  id: number;
  x: number;
  y: number;
  vy: number;
  radius: number;
  hue: number;
  kind: "normal" | "heart" | "gold";
  wobblePhase: number;
}

interface DoodleStroke {
  points: Array<{ x: number; y: number; color: string }>;
}

interface DoodleStamp {
  x: number;
  y: number;
  kind: "heart" | "star" | "flower" | "note";
  color: string;
  size: number;
}

interface StageCanvasProps {
  activity: StageActivity;
  zones: NoteZone[];
  timbre: InstrumentTimbre;
  playMode: PlayMode;
  effectTheme: EffectTheme;
  doodleBrush: DoodleBrush;
  pitchReading: PitchReading | null;
  onNoteTriggered: (zone: NoteZone) => void;
  onGameEvent: (event: {
    activity: StageActivity;
    points: number;
    combo: number;
    cheer: string;
    absoluteScore?: number;
  }) => void;
}

const NOTE_GLYPHS = ["♪", "♫", "♩", "♬"];
const STAR_COLORS = ["#F59E0B", "#E14D7A", "#EC4899", "#38BDF8", "#A855F7"];
const CHEERS = [
  "Yay!",
  "So cute!",
  "Nice catch!",
  "Sparkly!",
  "Woohoo!",
  "Sweet!",
];
const KEYBOARD_NOTE_KEYS = ["a", "s", "d", "f", "g", "h", "j", "k"];
const MEMORY_PADS = [
  { id: 0, label: "Rose", key: "1", altKey: "a", midi: 72, color: "#E14D7A" },
  { id: 1, label: "Gold", key: "2", altKey: "s", midi: 76, color: "#F59E0B" },
  { id: 2, label: "Mint", key: "3", altKey: "d", midi: 79, color: "#10B981" },
  { id: 3, label: "Sky", key: "4", altKey: "f", midi: 84, color: "#0EA5E9" },
];

export const StageCanvas: React.FC<StageCanvasProps> = ({
  activity,
  zones,
  timbre,
  playMode,
  effectTheme,
  doodleBrush,
  pitchReading,
  onNoteTriggered,
  onGameEvent,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [cameraStatus, setCameraStatus] = useState<
    "idle" | "loading" | "active" | "error"
  >("idle");
  const [cameraError, setCameraError] = useState<string>("");
  const [handsDetected, setHandsDetected] = useState<number>(0);
  const [lastPlayedLabel, setLastPlayedLabel] = useState<string>("");
  const [gameScore, setGameScore] = useState<number>(0);
  const [gameCombo, setGameCombo] = useState<number>(0);

  // Memory Echo state
  const [memoryPhase, setMemoryPhase] = useState<
    "idle" | "showing" | "input" | "lost"
  >("idle");
  const [memoryRound, setMemoryRound] = useState<number>(0);

  // Latest props synced to refs
  const activityRef = useRef(activity);
  const zonesRef = useRef(zones);
  const timbreRef = useRef(timbre);
  const playModeRef = useRef(playMode);
  const effectThemeRef = useRef(effectTheme);
  const doodleBrushRef = useRef(doodleBrush);
  const pitchRef = useRef(pitchReading);
  const onNoteRef = useRef(onNoteTriggered);
  const onGameEventRef = useRef(onGameEvent);

  activityRef.current = activity;
  zonesRef.current = zones;
  timbreRef.current = timbre;
  playModeRef.current = playMode;
  effectThemeRef.current = effectTheme;
  doodleBrushRef.current = doodleBrush;
  pitchRef.current = pitchReading;
  onNoteRef.current = onNoteTriggered;
  onGameEventRef.current = onGameEvent;

  // Game & animation state refs
  const particlesRef = useRef<Particle[]>([]);
  const trailsRef = useRef<Map<number, TrailPoint[]>>(new Map());
  const zoneGlowRef = useRef<Map<string, number>>(new Map());
  const handStateRef = useRef<
    Map<
      number,
      {
        lastZoneId: string | null;
        wasPinching: boolean;
        smoothX: number;
        smoothY: number;
        doodleStrokeIdx: number | null;
      }
    >
  >(new Map());

  const starsRef = useRef<FallingStar[]>([]);
  const bubblesRef = useRef<FloatingBubble[]>([]);
  const doodleStrokesRef = useRef<DoodleStroke[]>([]);
  const doodleStampsRef = useRef<DoodleStamp[]>([]);
  const nextEntityIdRef = useRef<number>(1);
  const comboRef = useRef<number>(0);
  const scoreRef = useRef<number>(0);
  const lastSpawnRef = useRef<number>(0);

  // Cloud Catcher basket (keyboard A/D or ArrowLeft/ArrowRight or pointer)
  const basketXRef = useRef<number>(0.5);
  const keysPressedRef = useRef<Set<string>>(new Set());

  // Memory Echo refs
  const memorySeqRef = useRef<number[]>([]);
  const memoryInputIdxRef = useRef<number>(0);
  const memoryPhaseRef = useRef<"idle" | "showing" | "input" | "lost">("idle");
  const memoryPadGlowRef = useRef<[number, number, number, number]>([
    0, 0, 0, 0,
  ]);
  const memoryTimersRef = useRef<number[]>([]);

  memoryPhaseRef.current = memoryPhase;

  const pointerDownRef = useRef(false);
  const pointerPosRef = useRef<{ x: number; y: number } | null>(null);
  const pointerLastZoneRef = useRef<string | null>(null);
  const pointerStrokeIdxRef = useRef<number | null>(null);

  const clearMemoryTimers = () => {
    memoryTimersRef.current.forEach((id) => window.clearTimeout(id));
    memoryTimersRef.current = [];
  };

  useEffect(() => {
    comboRef.current = 0;
    scoreRef.current = 0;
    setGameScore(0);
    setGameCombo(0);
    starsRef.current = [];
    bubblesRef.current = [];
    setLastPlayedLabel("");
    basketXRef.current = 0.5;
    clearMemoryTimers();
    setMemoryPhase("idle");
    setMemoryRound(0);
    memorySeqRef.current = [];
    memoryInputIdxRef.current = 0;
  }, [activity]);

  const spawnBurst = useCallback(
    (
      x: number,
      y: number,
      color: string,
      theme: EffectTheme,
      count = 16,
      labelText?: string
    ) => {
      const parts = particlesRef.current;
      parts.push({
        x,
        y,
        vx: 0,
        vy: 0,
        size: 16,
        alpha: 0.9,
        decay: 0.024,
        color,
        kind: "ring",
        rotation: 0,
        vRot: 0,
      });

      if (labelText) {
        parts.push({
          x,
          y: y - 14,
          vx: 0,
          vy: -1.4,
          size: 18,
          alpha: 1,
          decay: 0.02,
          color,
          kind: "text",
          glyph: labelText,
          rotation: 0,
          vRot: 0,
        });
      }

      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
        const speed = 1.4 + Math.random() * 3.4;

        let kind: Particle["kind"] = "spark";
        if (theme === "stardust") {
          kind = i % 3 === 0 ? "note" : "spark";
        } else if (theme === "blossom") {
          kind = i % 3 === 0 ? "heart" : "petal";
        } else {
          kind = i % 4 === 0 ? "note" : "spark";
        }

        parts.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 0.8,
          size:
            kind === "note" ? 18 + Math.random() * 8 : 6 + Math.random() * 7,
          alpha: 1,
          decay: 0.015 + Math.random() * 0.014,
          color,
          kind,
          glyph: NOTE_GLYPHS[i % NOTE_GLYPHS.length],
          rotation: Math.random() * Math.PI * 2,
          vRot: (Math.random() - 0.5) * 0.08,
        });
      }

      if (parts.length > 340) {
        parts.splice(0, parts.length - 340);
      }
    },
    []
  );

  const triggerZone = useCallback(
    (zone: NoteZone, x: number, y: number) => {
      const mode = playModeRef.current;
      const t = timbreRef.current;
      if (mode === "chords" && zone.chordMidis) {
        soundEngine.playChord(zone.chordMidis, t, 0.78);
      } else {
        soundEngine.playNote(zone.midi, t, 0.8, 1.35);
      }
      zoneGlowRef.current.set(zone.id, 1);
      setLastPlayedLabel(zone.label);
      spawnBurst(x, y, zone.color, effectThemeRef.current, 18);
      onNoteRef.current(zone);
    },
    [spawnBurst]
  );

  const findZoneAt = (normX: number, normY: number): NoteZone | null => {
    const currentZones = zonesRef.current;
    if (currentZones.length === 0) return null;

    if (playModeRef.current === "melody") {
      if (normY < 0.06 || normY > 0.92) return null;
      const idx = Math.floor(normX * currentZones.length);
      if (idx < 0 || idx >= currentZones.length) return null;
      return currentZones[idx];
    }

    const cols = 3;
    const rows = 2;
    const padX = 0.06;
    const padY = 0.12;
    if (
      normX < padX ||
      normX > 1 - padX ||
      normY < padY ||
      normY > 1 - padY
    ) {
      return null;
    }
    const col = Math.min(
      cols - 1,
      Math.floor(((normX - padX) / (1 - padX * 2)) * cols)
    );
    const row = Math.min(
      rows - 1,
      Math.floor(((normY - padY) / (1 - padY * 2)) * rows)
    );
    return currentZones[row * cols + col] ?? null;
  };

  const getBrushColor = (now: number): string => {
    const brush = doodleBrushRef.current;
    if (brush === "gold") return "#F59E0B";
    if (brush === "blossom") {
      return Math.floor(now / 120) % 2 === 0 ? "#E14D7A" : "#FB7185";
    }
    const hue = Math.floor((now / 12) % 360);
    return `hsl(${hue}, 85%, 64%)`;
  };

  const awardStarCatch = useCallback(
    (s: FallingStar, w: number, h: number) => {
      const pts = s.bonus ? 3 : 1;
      scoreRef.current += pts;
      comboRef.current += 1;
      setGameScore(scoreRef.current);
      setGameCombo(comboRef.current);
      soundEngine.playStarChime(comboRef.current);
      const cheer = s.bonus
        ? "Bonus +3!"
        : CHEERS[comboRef.current % CHEERS.length];
      spawnBurst(
        s.x * w,
        s.y * h,
        s.color,
        "stardust",
        s.bonus ? 24 : 16,
        `+${pts}`
      );
      onGameEventRef.current({
        activity: "starcatcher",
        points: pts,
        combo: comboRef.current,
        cheer,
        absoluteScore: scoreRef.current,
      });
    },
    [spawnBurst]
  );

  const checkStarCatch = useCallback(
    (normX: number, normY: number, w: number, h: number) => {
      const stars = starsRef.current;
      for (let i = stars.length - 1; i >= 0; i--) {
        const s = stars[i];
        const dist = Math.hypot((normX - s.x) * (w / h), normY - s.y);
        if (dist < 0.095) {
          stars.splice(i, 1);
          awardStarCatch(s, w, h);
        }
      }
    },
    [awardStarCatch]
  );

  const popBubbleAtIndex = useCallback(
    (idx: number, w: number, h: number) => {
      const b = bubblesRef.current[idx];
      if (!b) return;
      bubblesRef.current.splice(idx, 1);
      const pts = b.kind === "normal" ? 1 : 2;
      scoreRef.current += pts;
      comboRef.current += 1;
      setGameScore(scoreRef.current);
      setGameCombo(comboRef.current);
      soundEngine.playBubblePop(comboRef.current % 8);
      const color =
        b.kind === "gold"
          ? "#F59E0B"
          : b.kind === "heart"
          ? "#E14D7A"
          : `hsl(${b.hue}, 82%, 65%)`;
      const cheer =
        b.kind === "heart"
          ? "Heart pop!"
          : CHEERS[comboRef.current % CHEERS.length];
      spawnBurst(
        b.x * w,
        b.y * h,
        color,
        b.kind === "heart" ? "blossom" : "aurora",
        16,
        `+${pts}`
      );
      onGameEventRef.current({
        activity: "bubbles",
        points: pts,
        combo: comboRef.current,
        cheer,
        absoluteScore: scoreRef.current,
      });
    },
    [spawnBurst]
  );

  const checkBubblePop = useCallback(
    (normX: number, normY: number, w: number, h: number) => {
      const bubbles = bubblesRef.current;
      for (let i = bubbles.length - 1; i >= 0; i--) {
        const b = bubbles[i];
        const dist = Math.hypot((normX - b.x) * (w / h), normY - b.y);
        if (dist < b.radius + 0.04) {
          popBubbleAtIndex(i, w, h);
        }
      }
    },
    [popBubbleAtIndex]
  );

  // Memory Echo logic
  const playMemoryStep = useCallback(
    (padIdx: number) => {
      const pad = MEMORY_PADS[padIdx];
      if (!pad) return;
      memoryPadGlowRef.current[padIdx] = 1;
      soundEngine.playNote(pad.midi, "musicbox", 0.8, 0.7);
      const canvas = canvasRef.current;
      if (canvas) {
        const col = padIdx % 2;
        const row = Math.floor(padIdx / 2);
        const cx = (col === 0 ? 0.28 : 0.72) * canvas.width;
        const cy = (row === 0 ? 0.28 : 0.68) * canvas.height;
        spawnBurst(cx, cy, pad.color, "stardust", 12);
      }
    },
    [spawnBurst]
  );

  const playMemorySequence = useCallback(
    (seq: number[]) => {
      clearMemoryTimers();
      setMemoryPhase("showing");
      memoryPhaseRef.current = "showing";

      seq.forEach((padIdx, i) => {
        const t = window.setTimeout(() => {
          playMemoryStep(padIdx);
        }, 420 + i * 520);
        memoryTimersRef.current.push(t);
      });

      const doneTimer = window.setTimeout(() => {
        memoryInputIdxRef.current = 0;
        setMemoryPhase("input");
        memoryPhaseRef.current = "input";
      }, 420 + seq.length * 520);
      memoryTimersRef.current.push(doneTimer);
    },
    [playMemoryStep]
  );

  const startMemoryGame = useCallback(() => {
    soundEngine.ensureContext();
    const first = Math.floor(Math.random() * 4);
    memorySeqRef.current = [first];
    setMemoryRound(1);
    setGameScore(1);
    playMemorySequence([first]);
  }, [playMemorySequence]);

  const handleMemoryPadPress = useCallback(
    (padIdx: number) => {
      if (memoryPhaseRef.current === "idle" || memoryPhaseRef.current === "lost") {
        startMemoryGame();
        return;
      }
      if (memoryPhaseRef.current !== "input") return;

      playMemoryStep(padIdx);
      const expected = memorySeqRef.current[memoryInputIdxRef.current];
      if (padIdx === expected) {
        memoryInputIdxRef.current += 1;
        if (memoryInputIdxRef.current >= memorySeqRef.current.length) {
          const completedRound = memorySeqRef.current.length;
          setGameScore(completedRound);
          onGameEventRef.current({
            activity: "memory",
            points: 1,
            combo: completedRound,
            cheer: `Round ${completedRound} clear!`,
            absoluteScore: completedRound,
          });
          const nextSeq = [
            ...memorySeqRef.current,
            Math.floor(Math.random() * 4),
          ];
          memorySeqRef.current = nextSeq;
          setMemoryRound(nextSeq.length);
          const nextTimer = window.setTimeout(() => {
            playMemorySequence(nextSeq);
          }, 550);
          memoryTimersRef.current.push(nextTimer);
        }
      } else {
        setMemoryPhase("lost");
        memoryPhaseRef.current = "lost";
        soundEngine.playNote(54, "piano", 0.65, 0.8);
        onGameEventRef.current({
          activity: "memory",
          points: 0,
          combo: 0,
          cheer: "Oops! Try again!",
          absoluteScore: Math.max(0, memorySeqRef.current.length - 1),
        });
      }
    },
    [playMemorySequence, playMemoryStep, startMemoryGame]
  );

  const findMemoryPadAt = (normX: number, normY: number): number | null => {
    const padX = 0.08;
    const padY = 0.1;
    if (
      normX < padX ||
      normX > 1 - padX ||
      normY < padY ||
      normY > 1 - padY
    ) {
      return null;
    }
    const col = normX < 0.5 ? 0 : 1;
    const row = normY < 0.5 ? 0 : 1;
    return row * 2 + col;
  };

  // Stamp sticker helper for mouse/mobile/keyboard
  const handleStampSticker = useCallback(
    (kind: DoodleStamp["kind"]) => {
      soundEngine.ensureContext();
      const canvas = canvasRef.current;
      const x = 0.18 + Math.random() * 0.64;
      const y = 0.18 + Math.random() * 0.64;
      const color = getBrushColor(performance.now());
      doodleStampsRef.current.push({ x, y, kind, color, size: 18 });
      soundEngine.playNote(76, "musicbox", 0.55, 0.7);
      if (canvas) {
        spawnBurst(x * canvas.width, y * canvas.height, color, "blossom", 10);
      }
      onGameEventRef.current({
        activity: "doodle",
        points: 1,
        combo: 1,
        cheer: "Cute sticker!",
      });
    },
    [spawnBurst]
  );

  // Full Keyboard Controls across ALL games!
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT")
      ) {
        return;
      }

      const key = e.key.toLowerCase();
      keysPressedRef.current.add(key);

      if (e.repeat) return;

      const mode = activityRef.current;
      const canvas = canvasRef.current;
      const w = canvas?.width ?? 800;
      const h = canvas?.height ?? 500;

      if (mode === "music") {
        let idx = KEYBOARD_NOTE_KEYS.indexOf(key);
        if (idx === -1 && /^[1-8]$/.test(key)) {
          idx = Number(key) - 1;
        }
        const zone = zonesRef.current[idx];
        if (zone) {
          const cx = ((idx + 0.5) / zonesRef.current.length) * w;
          const cy = h * 0.5;
          triggerZone(zone, cx, cy);
        }
      } else if (mode === "bubbles") {
        if (key === " " || key === "enter") {
          e.preventDefault();
          if (bubblesRef.current.length > 0) {
            // Pop highest-up bubble
            let topIdx = 0;
            for (let i = 1; i < bubblesRef.current.length; i++) {
              if (bubblesRef.current[i].y < bubblesRef.current[topIdx].y) {
                topIdx = i;
              }
            }
            popBubbleAtIndex(topIdx, w, h);
          }
        }
      } else if (mode === "memory") {
        const padMatch = MEMORY_PADS.find(
          (p) => p.key === key || p.altKey === key
        );
        if (padMatch) {
          handleMemoryPadPress(padMatch.id);
        } else if (key === " " || key === "enter") {
          e.preventDefault();
          if (
            memoryPhaseRef.current === "idle" ||
            memoryPhaseRef.current === "lost"
          ) {
            startMemoryGame();
          }
        }
      } else if (mode === "doodle") {
        if (key === "c") {
          doodleStrokesRef.current = [];
          doodleStampsRef.current = [];
        } else if (key === "1") {
          handleStampSticker("heart");
        } else if (key === "2") {
          handleStampSticker("star");
        } else if (key === "3") {
          handleStampSticker("flower");
        } else if (key === "4") {
          handleStampSticker("note");
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keysPressedRef.current.delete(e.key.toLowerCase());
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, [
    handleMemoryPadPress,
    handleStampSticker,
    popBubbleAtIndex,
    startMemoryGame,
    triggerZone,
  ]);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((tr) => tr.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    handStateRef.current.clear();
    trailsRef.current.clear();
    setHandsDetected(0);
    setCameraStatus("idle");
  };

  const startCamera = async () => {
    setCameraError("");
    setCameraStatus("loading");
    soundEngine.ensureContext();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 1280 },
          height: { ideal: 720 },
          facingMode: "user",
        },
        audio: false,
      });
      streamRef.current = stream;

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      await getHandLandmarker();
      setCameraStatus("active");
    } catch (err) {
      stopCamera();
      setCameraStatus("error");
      setCameraError(
        err instanceof Error
          ? err.message
          : "Camera unavailable."
      );
    }
  };

  useEffect(() => {
    return () => {
      stopCamera();
      clearMemoryTimers();
    };
  }, []);

  // Main render + CV + game loop
  useEffect(() => {
    let animId = 0;
    let lastVideoTime = -1;
    let landmarkerReady: Awaited<ReturnType<typeof getHandLandmarker>> | null =
      null;

    if (cameraStatus === "active") {
      void getHandLandmarker().then((lm) => {
        landmarkerReady = lm;
      });
    }

    const renderFrame = (now: number) => {
      const canvas = canvasRef.current;
      if (!canvas) {
        animId = requestAnimationFrame(renderFrame);
        return;
      }

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      const targetW = Math.max(280, Math.floor(rect.width * dpr));
      const targetH = Math.max(200, Math.floor(rect.height * dpr));
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      const ctx = canvas.getContext("2d");
      if (!ctx) {
        animId = requestAnimationFrame(renderFrame);
        return;
      }

      const w = canvas.width;
      const h = canvas.height;
      const mode = activityRef.current;
      const isCamera = cameraStatus === "active";

      // Keyboard movement for Star Catcher cloud basket
      if (mode === "starcatcher") {
        const keys = keysPressedRef.current;
        if (keys.has("arrowleft") || keys.has("a")) {
          basketXRef.current = Math.max(0.08, basketXRef.current - 0.014);
        }
        if (keys.has("arrowright") || keys.has("d")) {
          basketXRef.current = Math.min(0.92, basketXRef.current + 0.014);
        }
      }

      ctx.save();
      ctx.clearRect(0, 0, w, h);

      // 1. Background
      const video = videoRef.current;
      if (isCamera && video && video.readyState >= 2 && video.videoWidth > 0) {
        const vw = video.videoWidth;
        const vh = video.videoHeight;
        const scale = Math.max(w / vw, h / vh);
        const drawW = vw * scale;
        const drawH = vh * scale;
        const dx = (w - drawW) / 2;
        const dy = (h - drawH) / 2;

        ctx.save();
        ctx.translate(w, 0);
        ctx.scale(-1, 1);
        ctx.drawImage(video, dx, dy, drawW, drawH);
        ctx.restore();

        ctx.fillStyle = "rgba(38, 30, 43, 0.22)";
        ctx.fillRect(0, 0, w, h);
      } else {
        const grad = ctx.createLinearGradient(0, 0, w, h);
        grad.addColorStop(0, "#FDF8F3");
        grad.addColorStop(0.5, "#F9EEF2");
        grad.addColorStop(1, "#F3EFE8");
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);
      }

      // 2. Voice-reactive glow
      const pitch = pitchRef.current;
      if (pitch) {
        const hue = ((pitch.midiFloat % 12) / 12) * 360;
        const pulseRadius =
          Math.min(w, h) * (0.22 + Math.min(0.28, pitch.rms * 1.4));
        const aura = ctx.createRadialGradient(
          w / 2,
          h / 2,
          pulseRadius * 0.15,
          w / 2,
          h / 2,
          pulseRadius
        );
        aura.addColorStop(0, `hsla(${hue}, 82%, 68%, 0.26)`);
        aura.addColorStop(1, `hsla(${hue}, 82%, 68%, 0)`);
        ctx.fillStyle = aura;
        ctx.beginPath();
        ctx.arc(w / 2, h / 2, pulseRadius, 0, Math.PI * 2);
        ctx.fill();
      }

      // 3. Activity Graphics
      if (mode === "music") {
        const currentZones = zonesRef.current;
        if (playModeRef.current === "melody" && currentZones.length > 0) {
          const ribbonW = w / currentZones.length;
          const topY = h * 0.08;
          const ribbonH = h * 0.8;

          currentZones.forEach((zone, idx) => {
            const glow = zoneGlowRef.current.get(zone.id) ?? 0;
            if (glow > 0.01) zoneGlowRef.current.set(zone.id, glow * 0.91);

            const x = idx * ribbonW + 4 * dpr;
            const rw = ribbonW - 8 * dpr;
            ctx.save();
            ctx.beginPath();
            ctx.roundRect(x, topY, rw, ribbonH, 12 * dpr);
            ctx.fillStyle = `${zone.color}${Math.round(
              ((isCamera ? 0.14 : 0.1) + glow * 0.34) * 255
            )
              .toString(16)
              .padStart(2, "0")}`;
            ctx.fill();

            ctx.lineWidth = (1.2 + glow * 2.5) * dpr;
            ctx.strokeStyle =
              glow > 0.05
                ? zone.color
                : isCamera
                ? "rgba(255,255,255,0.34)"
                : "rgba(38,30,43,0.14)";
            ctx.stroke();

            ctx.fillStyle = isCamera ? "#FFFFFF" : "#261E2B";
            ctx.font = `600 ${Math.round(13 * dpr)}px "Plus Jakarta Sans", sans-serif`;
            ctx.textAlign = "center";
            ctx.fillText(zone.label, x + rw / 2, topY + 24 * dpr);

            // Subtle keyboard shortcut hint at bottom on desktop width
            if (w >= 640 * dpr) {
              ctx.fillStyle = isCamera
                ? "rgba(255,255,255,0.65)"
                : "rgba(110,98,117,0.75)";
              ctx.font = `600 ${Math.round(10 * dpr)}px "JetBrains Mono", monospace`;
              ctx.fillText(
                KEYBOARD_NOTE_KEYS[idx]?.toUpperCase() ?? "",
                x + rw / 2,
                topY + ribbonH - 12 * dpr
              );
            }
            ctx.restore();
          });
        } else if (currentZones.length > 0) {
          const cols = 3;
          const rows = 2;
          const padX = w * 0.05;
          const padY = h * 0.11;
          const cellW = (w - padX * 2) / cols;
          const cellH = (h - padY * 2) / rows;

          currentZones.forEach((zone, idx) => {
            const col = idx % cols;
            const row = Math.floor(idx / cols);
            const x = padX + col * cellW + 6 * dpr;
            const y = padY + row * cellH + 6 * dpr;
            const cw = cellW - 12 * dpr;
            const ch = cellH - 12 * dpr;
            const glow = zoneGlowRef.current.get(zone.id) ?? 0;
            if (glow > 0.01) zoneGlowRef.current.set(zone.id, glow * 0.91);

            ctx.save();
            ctx.beginPath();
            ctx.roundRect(x, y, cw, ch, 16 * dpr);
            ctx.fillStyle = `${zone.color}${Math.round((0.15 + glow * 0.35) * 255)
              .toString(16)
              .padStart(2, "0")}`;
            ctx.fill();
            ctx.lineWidth = (1.5 + glow * 2.5) * dpr;
            ctx.strokeStyle =
              glow > 0.05
                ? zone.color
                : isCamera
                ? "rgba(255,255,255,0.38)"
                : "rgba(38,30,43,0.16)";
            ctx.stroke();

            ctx.fillStyle = isCamera ? "#FFFFFF" : "#261E2B";
            ctx.font = `700 ${Math.round(19 * dpr)}px "Fraunces", serif`;
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillText(zone.label, x + cw / 2, y + ch / 2);

            if (w >= 640 * dpr) {
              ctx.fillStyle = isCamera
                ? "rgba(255,255,255,0.65)"
                : "rgba(110,98,117,0.75)";
              ctx.font = `600 ${Math.round(10 * dpr)}px "JetBrains Mono", monospace`;
              ctx.fillText(
                KEYBOARD_NOTE_KEYS[idx]?.toUpperCase() ?? "",
                x + cw / 2,
                y + ch - 14 * dpr
              );
            }
            ctx.restore();
          });
        }
      } else if (mode === "starcatcher") {
        if (now - lastSpawnRef.current > 640 && starsRef.current.length < 12) {
          lastSpawnRef.current = now;
          const shapes: FallingStar["shape"][] = ["star", "heart", "note"];
          const bonus = Math.random() < 0.16;
          starsRef.current.push({
            id: nextEntityIdRef.current++,
            x: 0.08 + Math.random() * 0.84,
            y: -0.06,
            vy: 0.0023 + Math.random() * 0.0018,
            size: bonus ? 24 : 18 + Math.random() * 6,
            color: bonus
              ? "#F59E0B"
              : STAR_COLORS[Math.floor(Math.random() * STAR_COLORS.length)],
            shape: bonus
              ? "star"
              : shapes[Math.floor(Math.random() * shapes.length)],
            bonus,
            rotation: Math.random() * Math.PI * 2,
            wobblePhase: Math.random() * Math.PI * 2,
          });
        }

        // Draw Cloud Catcher Basket at bottom (works with Keyboard A/D/Arrows + Mouse/Touch!)
        const bx = basketXRef.current * w;
        const by = h * 0.84;
        const bw = 96 * dpr;
        ctx.save();
        ctx.fillStyle = "rgba(255, 255, 255, 0.92)";
        ctx.strokeStyle = "#E14D7A";
        ctx.lineWidth = 2.5 * dpr;
        ctx.beginPath();
        ctx.roundRect(bx - bw / 2, by - 14 * dpr, bw, 28 * dpr, 14 * dpr);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = "#261E2B";
        ctx.font = `700 ${Math.round(11 * dpr)}px "Plus Jakarta Sans", sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("☁ Catcher", bx, by);
        ctx.restore();

        // Update & draw falling stars
        for (let i = starsRef.current.length - 1; i >= 0; i--) {
          const s = starsRef.current[i];
          s.y += s.vy;
          s.x += Math.sin(now * 0.0025 + s.wobblePhase) * 0.0008;
          s.rotation += 0.025;

          // Check Cloud Basket catch!
          if (
            s.y >= 0.78 &&
            s.y <= 0.89 &&
            Math.abs(s.x - basketXRef.current) < 0.1
          ) {
            starsRef.current.splice(i, 1);
            awardStarCatch(s, w, h);
            continue;
          }

          if (s.y > 1.06) {
            starsRef.current.splice(i, 1);
            comboRef.current = 0;
            setGameCombo(0);
            continue;
          }

          const sx = s.x * w;
          const sy = s.y * h;
          ctx.save();
          ctx.translate(sx, sy);
          ctx.rotate(
            s.shape === "star" ? s.rotation : Math.sin(now * 0.004 + i) * 0.2
          );

          if (s.bonus) {
            ctx.shadowColor = "#FCD34D";
            ctx.shadowBlur = 16 * dpr;
          }

          ctx.fillStyle = s.color;
          if (s.shape === "star") {
            const spikes = 5;
            const outerR = s.size * dpr;
            const innerR = outerR * 0.48;
            ctx.beginPath();
            for (let k = 0; k < spikes * 2; k++) {
              const r = k % 2 === 0 ? outerR : innerR;
              const ang = (k * Math.PI) / spikes - Math.PI / 2;
              const px = Math.cos(ang) * r;
              const py = Math.sin(ang) * r;
              if (k === 0) ctx.moveTo(px, py);
              else ctx.lineTo(px, py);
            }
            ctx.closePath();
            ctx.fill();
            ctx.lineWidth = 2 * dpr;
            ctx.strokeStyle = "#FFFFFF";
            ctx.stroke();
          } else if (s.shape === "heart") {
            const hs = s.size * 0.72 * dpr;
            ctx.beginPath();
            ctx.moveTo(0, hs * 0.45);
            ctx.bezierCurveTo(-hs, -hs * 0.4, -hs * 0.5, -hs * 1.25, 0, -hs * 0.45);
            ctx.bezierCurveTo(hs * 0.5, -hs * 1.25, hs, -hs * 0.4, 0, hs * 0.45);
            ctx.fill();
            ctx.lineWidth = 1.8 * dpr;
            ctx.strokeStyle = "#FFFFFF";
            ctx.stroke();
          } else {
            ctx.font = `700 ${Math.round(s.size * 1.45 * dpr)}px "Plus Jakarta Sans", sans-serif`;
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillText("♫", 0, 0);
          }
          ctx.restore();
        }
      } else if (mode === "bubbles") {
        if (now - lastSpawnRef.current > 520 && bubblesRef.current.length < 15) {
          lastSpawnRef.current = now;
          const roll = Math.random();
          const kind: FloatingBubble["kind"] =
            roll < 0.15 ? "gold" : roll < 0.35 ? "heart" : "normal";
          bubblesRef.current.push({
            id: nextEntityIdRef.current++,
            x: 0.1 + Math.random() * 0.8,
            y: 1.08,
            vy: 0.002 + Math.random() * 0.0018,
            radius: 0.055 + Math.random() * 0.025,
            hue: Math.floor(Math.random() * 360),
            kind,
            wobblePhase: Math.random() * Math.PI * 2,
          });
        }

        for (let i = bubblesRef.current.length - 1; i >= 0; i--) {
          const b = bubblesRef.current[i];
          b.y -= b.vy;
          b.x += Math.sin(now * 0.002 + b.wobblePhase) * 0.001;
          if (b.y < -0.1) {
            bubblesRef.current.splice(i, 1);
            continue;
          }

          const bx = b.x * w;
          const by = b.y * h;
          const br = b.radius * Math.min(w, h);
          const strokeColor =
            b.kind === "gold"
              ? "#F59E0B"
              : b.kind === "heart"
              ? "#E14D7A"
              : `hsl(${b.hue}, 80%, 66%)`;

          ctx.save();
          ctx.beginPath();
          ctx.arc(bx, by, br, 0, Math.PI * 2);
          ctx.fillStyle =
            b.kind === "gold"
              ? "rgba(252, 211, 77, 0.25)"
              : b.kind === "heart"
              ? "rgba(244, 114, 182, 0.22)"
              : `hsla(${b.hue}, 82%, 75%, 0.2)`;
          ctx.fill();
          ctx.lineWidth = 2.2 * dpr;
          ctx.strokeStyle = strokeColor;
          ctx.stroke();

          ctx.beginPath();
          ctx.arc(
            bx - br * 0.3,
            by - br * 0.3,
            br * 0.28,
            -Math.PI * 0.9,
            -Math.PI * 0.2
          );
          ctx.strokeStyle = "rgba(255, 255, 255, 0.85)";
          ctx.lineWidth = 2.5 * dpr;
          ctx.lineCap = "round";
          ctx.stroke();

          if (b.kind === "heart") {
            ctx.fillStyle = "#E14D7A";
            const hs = br * 0.42;
            ctx.beginPath();
            ctx.moveTo(bx, by + hs * 0.45);
            ctx.bezierCurveTo(bx - hs, by - hs * 0.4, bx - hs * 0.5, by - hs * 1.2, bx, by - hs * 0.4);
            ctx.bezierCurveTo(bx + hs * 0.5, by - hs * 1.2, bx + hs, by - hs * 0.4, bx, by + hs * 0.45);
            ctx.fill();
          } else if (b.kind === "gold") {
            ctx.fillStyle = "#F59E0B";
            ctx.font = `700 ${Math.round(br * 0.8)}px "Plus Jakarta Sans", sans-serif`;
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillText("★", bx, by + 1 * dpr);
          }
          ctx.restore();
        }
      } else if (mode === "memory") {
        const padX = w * 0.08;
        const padY = h * 0.1;
        const gap = 12 * dpr;
        const cellW = (w - padX * 2 - gap) / 2;
        const cellH = (h - padY * 2 - gap) / 2;

        MEMORY_PADS.forEach((pad, idx) => {
          const glow = memoryPadGlowRef.current[idx];
          if (glow > 0.01) memoryPadGlowRef.current[idx] = glow * 0.89;
          else memoryPadGlowRef.current[idx] = 0;

          const col = idx % 2;
          const row = Math.floor(idx / 2);
          const x = padX + col * (cellW + gap);
          const y = padY + row * (cellH + gap);

          ctx.save();
          ctx.beginPath();
          ctx.roundRect(x, y, cellW, cellH, 20 * dpr);
          ctx.fillStyle = `${pad.color}${Math.round((0.18 + glow * 0.58) * 255)
            .toString(16)
            .padStart(2, "0")}`;
          ctx.fill();
          ctx.lineWidth = (2 + glow * 3) * dpr;
          ctx.strokeStyle = glow > 0.08 ? pad.color : `${pad.color}88`;
          ctx.stroke();

          ctx.fillStyle = isCamera ? "#FFFFFF" : "#261E2B";
          ctx.font = `700 ${Math.round(18 * dpr)}px "Fraunces", serif`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(pad.label, x + cellW / 2, y + cellH / 2 - 6 * dpr);

          ctx.fillStyle = isCamera
            ? "rgba(255,255,255,0.8)"
            : "rgba(110,98,117,0.85)";
          ctx.font = `600 ${Math.round(11 * dpr)}px "JetBrains Mono", monospace`;
          ctx.fillText(
            `Key ${pad.key} / ${pad.altKey.toUpperCase()}`,
            x + cellW / 2,
            y + cellH / 2 + 16 * dpr
          );
          ctx.restore();
        });
      } else if (mode === "doodle") {
        doodleStrokesRef.current.forEach((stroke) => {
          if (stroke.points.length < 2) return;
          for (let i = 1; i < stroke.points.length; i++) {
            const p0 = stroke.points[i - 1];
            const p1 = stroke.points[i];
            ctx.beginPath();
            ctx.moveTo(p0.x * w, p0.y * h);
            ctx.lineTo(p1.x * w, p1.y * h);
            ctx.strokeStyle = p1.color;
            ctx.lineWidth = 7 * dpr;
            ctx.lineCap = "round";
            ctx.lineJoin = "round";
            ctx.stroke();
          }
        });

        doodleStampsRef.current.forEach((st) => {
          const sx = st.x * w;
          const sy = st.y * h;
          ctx.save();
          ctx.translate(sx, sy);
          ctx.fillStyle = st.color;
          if (st.kind === "heart") {
            const hs = st.size * 0.7 * dpr;
            ctx.beginPath();
            ctx.moveTo(0, hs * 0.45);
            ctx.bezierCurveTo(-hs, -hs * 0.4, -hs * 0.5, -hs * 1.2, 0, -hs * 0.4);
            ctx.bezierCurveTo(hs * 0.5, -hs * 1.2, hs, -hs * 0.4, 0, hs * 0.45);
            ctx.fill();
          } else if (st.kind === "star") {
            ctx.font = `700 ${Math.round(st.size * 1.5 * dpr)}px "Plus Jakarta Sans", sans-serif`;
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillText("★", 0, 0);
          } else if (st.kind === "flower") {
            for (let p = 0; p < 5; p++) {
              const ang = (p * Math.PI * 2) / 5;
              ctx.beginPath();
              ctx.arc(
                Math.cos(ang) * 7 * dpr,
                Math.sin(ang) * 7 * dpr,
                6 * dpr,
                0,
                Math.PI * 2
              );
              ctx.fill();
            }
            ctx.fillStyle = "#FCD34D";
            ctx.beginPath();
            ctx.arc(0, 0, 4.5 * dpr, 0, Math.PI * 2);
            ctx.fill();
          } else {
            ctx.font = `700 ${Math.round(st.size * 1.5 * dpr)}px "Plus Jakarta Sans", sans-serif`;
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillText("♫", 0, 0);
          }
          ctx.restore();
        });
      }

      // Pointer hover check for games
      if (pointerDownRef.current && pointerPosRef.current) {
        const { x: nx, y: ny } = pointerPosRef.current;
        if (mode === "starcatcher") {
          basketXRef.current = Math.max(0.08, Math.min(0.92, nx));
          checkStarCatch(nx, ny, w, h);
        } else if (mode === "bubbles") {
          checkBubblePop(nx, ny, w, h);
        }
      }

      // 4. Computer Vision Hand Tracking
      let trackedHands: TrackedHand[] = [];
      if (
        isCamera &&
        landmarkerReady &&
        video &&
        video.readyState >= 2 &&
        video.currentTime !== lastVideoTime
      ) {
        lastVideoTime = video.currentTime;
        trackedHands = extractTrackedHands(landmarkerReady, video, now);
        setHandsDetected(trackedHands.length);

        trackedHands.forEach((hand) => {
          const prev = handStateRef.current.get(hand.id) ?? {
            lastZoneId: null,
            wasPinching: false,
            smoothX: hand.indexTip.x,
            smoothY: hand.indexTip.y,
            doodleStrokeIdx: null,
          };

          const smoothX = prev.smoothX * 0.5 + hand.indexTip.x * 0.5;
          const smoothY = prev.smoothY * 0.5 + hand.indexTip.y * 0.5;
          const px = smoothX * w;
          const py = smoothY * h;

          let nextZoneId = prev.lastZoneId;
          let nextStrokeIdx = prev.doodleStrokeIdx;

          if (mode === "music") {
            const zone = findZoneAt(smoothX, smoothY);
            const enteredNewZone = zone && zone.id !== prev.lastZoneId;
            const pinchedInsideZone =
              zone && hand.isPinching && !prev.wasPinching;
            if (zone && (enteredNewZone || pinchedInsideZone)) {
              triggerZone(zone, px, py);
            }
            nextZoneId = zone ? zone.id : null;
          } else if (mode === "starcatcher") {
            basketXRef.current = Math.max(0.08, Math.min(0.92, smoothX));
            checkStarCatch(smoothX, smoothY, w, h);
            checkStarCatch(hand.palmCenter.x, hand.palmCenter.y, w, h);
          } else if (mode === "bubbles") {
            checkBubblePop(smoothX, smoothY, w, h);
            checkBubblePop(hand.palmCenter.x, hand.palmCenter.y, w, h);
          } else if (mode === "memory") {
            const padIdx = findMemoryPadAt(smoothX, smoothY);
            if (padIdx !== null && hand.isPinching && !prev.wasPinching) {
              handleMemoryPadPress(padIdx);
            }
          } else if (mode === "doodle") {
            if (hand.isPinching && !prev.wasPinching) {
              const kinds: DoodleStamp["kind"][] = [
                "heart",
                "star",
                "flower",
                "note",
              ];
              const kind =
                kinds[doodleStampsRef.current.length % kinds.length];
              const color = getBrushColor(now);
              doodleStampsRef.current.push({
                x: smoothX,
                y: smoothY,
                kind,
                color,
                size: 16,
              });
              soundEngine.playNote(76, "musicbox", 0.55, 0.7);
              spawnBurst(px, py, color, "blossom", 10);
              nextStrokeIdx = null;
            } else if (!hand.isPinching) {
              const color = getBrushColor(now);
              if (nextStrokeIdx === null) {
                doodleStrokesRef.current.push({
                  points: [{ x: smoothX, y: smoothY, color }],
                });
                nextStrokeIdx = doodleStrokesRef.current.length - 1;
              } else {
                const stroke = doodleStrokesRef.current[nextStrokeIdx];
                if (stroke) {
                  stroke.points.push({ x: smoothX, y: smoothY, color });
                  if (stroke.points.length > 400) stroke.points.shift();
                }
              }
            }
          }

          const trail = trailsRef.current.get(hand.id) ?? [];
          trail.push({
            x: px,
            y: py,
            color: mode === "doodle" ? getBrushColor(now) : "#E14D7A",
            life: 1,
          });
          if (trail.length > 22) trail.shift();
          trailsRef.current.set(hand.id, trail);

          handStateRef.current.set(hand.id, {
            lastZoneId: nextZoneId,
            wasPinching: hand.isPinching,
            smoothX,
            smoothY,
            doodleStrokeIdx: nextStrokeIdx,
          });
        });
      }

      // 5. Render Aurora / Ribbon Trails
      trailsRef.current.forEach((trail, handId) => {
        for (let i = trail.length - 1; i >= 0; i--) {
          trail[i].life -= 0.048;
          if (trail[i].life <= 0) trail.splice(i, 1);
        }
        if (trail.length > 1) {
          for (let i = 1; i < trail.length; i++) {
            const p0 = trail[i - 1];
            const p1 = trail[i];
            ctx.beginPath();
            ctx.moveTo(p0.x, p0.y);
            ctx.lineTo(p1.x, p1.y);
            ctx.strokeStyle = p1.color;
            ctx.globalAlpha = Math.max(0, p1.life * 0.6);
            ctx.lineWidth =
              (effectThemeRef.current === "aurora" ? 12 : 6) *
              p1.life *
              dpr;
            ctx.lineCap = "round";
            ctx.stroke();
          }
          ctx.globalAlpha = 1;
        }
        if (trail.length === 0) trailsRef.current.delete(handId);
      });

      // 6. Render Hand Constellations
      trackedHands.forEach((hand) => {
        ctx.save();
        ctx.strokeStyle = "rgba(255, 255, 255, 0.65)";
        ctx.lineWidth = 2 * dpr;
        HAND_CONNECTIONS.forEach(([a, b]) => {
          const pa = hand.landmarks[a];
          const pb = hand.landmarks[b];
          if (!pa || !pb) return;
          ctx.beginPath();
          ctx.moveTo(pa.x * w, pa.y * h);
          ctx.lineTo(pb.x * w, pb.y * h);
          ctx.stroke();
        });

        [4, 8, 12, 16, 20].forEach((tipIdx) => {
          const pt = hand.landmarks[tipIdx];
          if (!pt) return;
          ctx.beginPath();
          ctx.arc(
            pt.x * w,
            pt.y * h,
            tipIdx === 8 ? 10 * dpr : 5 * dpr,
            0,
            Math.PI * 2
          );
          ctx.fillStyle = tipIdx === 8 ? "#E14D7A" : "#FFFDF9";
          ctx.fill();
          if (tipIdx === 8) {
            ctx.lineWidth = 2.5 * dpr;
            ctx.strokeStyle = "#FFFFFF";
            ctx.stroke();
          }
        });
        ctx.restore();
      });

      // 7. Particles
      const parts = particlesRef.current;
      for (let i = parts.length - 1; i >= 0; i--) {
        const p = parts[i];
        p.x += p.vx * dpr;
        p.y += p.vy * dpr;
        p.rotation += p.vRot;
        p.alpha -= p.decay;

        if (p.kind === "ring") p.size += 3.5 * dpr;
        else if (p.kind === "petal") {
          p.vy += 0.03;
          p.vx += Math.sin(now * 0.005 + i) * 0.03;
        }

        if (p.alpha <= 0) {
          parts.splice(i, 1);
          continue;
        }

        ctx.save();
        ctx.globalAlpha = Math.max(0, p.alpha);
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);

        if (p.kind === "ring") {
          ctx.beginPath();
          ctx.arc(0, 0, p.size, 0, Math.PI * 2);
          ctx.strokeStyle = p.color;
          ctx.lineWidth = 2.5 * dpr;
          ctx.stroke();
        } else if (p.kind === "text") {
          ctx.fillStyle = p.color;
          ctx.font = `700 ${Math.round(p.size * dpr)}px "Fraunces", serif`;
          ctx.textAlign = "center";
          ctx.fillText(p.glyph || "+1", 0, 0);
        } else if (p.kind === "note") {
          ctx.fillStyle = p.color;
          ctx.font = `700 ${Math.round(p.size * dpr)}px "Plus Jakarta Sans", sans-serif`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(p.glyph || "♪", 0, 0);
        } else if (p.kind === "petal") {
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.ellipse(
            0,
            0,
            p.size * dpr,
            p.size * 0.55 * dpr,
            0,
            0,
            Math.PI * 2
          );
          ctx.fill();
        } else if (p.kind === "heart") {
          ctx.fillStyle = p.color;
          const s = p.size * 0.55 * dpr;
          ctx.beginPath();
          ctx.moveTo(0, s * 0.4);
          ctx.bezierCurveTo(-s, -s * 0.4, -s * 0.5, -s * 1.2, 0, -s * 0.45);
          ctx.bezierCurveTo(s * 0.5, -s * 1.2, s, -s * 0.4, 0, s * 0.4);
          ctx.fill();
        } else {
          ctx.fillStyle = p.color;
          const s = p.size * dpr;
          ctx.beginPath();
          ctx.moveTo(0, -s);
          ctx.quadraticCurveTo(0, 0, s, 0);
          ctx.quadraticCurveTo(0, 0, 0, s);
          ctx.quadraticCurveTo(0, 0, -s, 0);
          ctx.quadraticCurveTo(0, 0, 0, -s);
          ctx.fill();
        }
        ctx.restore();
      }

      ctx.restore();
      animId = requestAnimationFrame(renderFrame);
    };

    animId = requestAnimationFrame(renderFrame);
    return () => cancelAnimationFrame(animId);
  }, [
    awardStarCatch,
    cameraStatus,
    checkBubblePop,
    checkStarCatch,
    handleMemoryPadPress,
    spawnBurst,
    triggerZone,
  ]);

  const handlePointer = (
    e: React.PointerEvent<HTMLCanvasElement>,
    isDown: boolean
  ) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (isDown) {
      soundEngine.ensureContext();
      pointerDownRef.current = true;
    }

    const rect = canvas.getBoundingClientRect();
    const normX = (e.clientX - rect.left) / rect.width;
    const normY = (e.clientY - rect.top) / rect.height;
    pointerPosRef.current = { x: normX, y: normY };

    const mode = activityRef.current;

    if (mode === "starcatcher" && !pointerDownRef.current) {
      // Allow smooth mouse hover to slide the catcher basket on desktop!
      basketXRef.current = Math.max(0.08, Math.min(0.92, normX));
    }

    if (!pointerDownRef.current) return;

    const px = normX * canvas.width;
    const py = normY * canvas.height;

    if (mode === "music") {
      const zone = findZoneAt(normX, normY);
      if (zone && (isDown || zone.id !== pointerLastZoneRef.current)) {
        triggerZone(zone, px, py);
        pointerLastZoneRef.current = zone.id;
      }
    } else if (mode === "starcatcher") {
      basketXRef.current = Math.max(0.08, Math.min(0.92, normX));
      checkStarCatch(normX, normY, canvas.width, canvas.height);
    } else if (mode === "bubbles") {
      checkBubblePop(normX, normY, canvas.width, canvas.height);
    } else if (mode === "memory" && isDown) {
      const padIdx = findMemoryPadAt(normX, normY);
      if (padIdx !== null) {
        handleMemoryPadPress(padIdx);
      }
    } else if (mode === "doodle") {
      const color = getBrushColor(performance.now());
      if (isDown || pointerStrokeIdxRef.current === null) {
        doodleStrokesRef.current.push({
          points: [{ x: normX, y: normY, color }],
        });
        pointerStrokeIdxRef.current = doodleStrokesRef.current.length - 1;
      } else {
        const stroke = doodleStrokesRef.current[pointerStrokeIdxRef.current];
        if (stroke) {
          stroke.points.push({ x: normX, y: normY, color });
        }
      }
    }

    const trail = trailsRef.current.get(99) ?? [];
    trail.push({
      x: px,
      y: py,
      color: mode === "doodle" ? getBrushColor(performance.now()) : "#E14D7A",
      life: 1,
    });
    if (trail.length > 20) trail.shift();
    trailsRef.current.set(99, trail);
  };

  const handleClearDoodle = () => {
    doodleStrokesRef.current = [];
    doodleStampsRef.current = [];
  };

  const handleSaveSnapshot = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const link = document.createElement("a");
    link.download = `songbird-snapshot-${Date.now()}.png`;
    link.href = canvas.toDataURL("image/png");
    link.click();
  };

  const stageInstruction = (() => {
    if (activity === "starcatcher") {
      return cameraStatus === "active"
        ? "Move hands or arrow keys to catch stars"
        : "Move mouse, drag finger, or use ← → keys";
    }
    if (activity === "bubbles") {
      return cameraStatus === "active"
        ? "Poke bubbles or press Space to pop"
        : "Tap, swipe, or press Space to pop bubbles";
    }
    if (activity === "memory") {
      if (memoryPhase === "showing") return "Watch & listen to the pattern...";
      if (memoryPhase === "input") return "Your turn! Tap petals or keys 1-4";
      if (memoryPhase === "lost") return "Oops! Tap Start to play again";
      return "Tap Start or press Space to play Memory Echo";
    }
    if (activity === "doodle") {
      return cameraStatus === "active"
        ? "Draw in the air · pinch to stamp"
        : "Drag with finger or mouse to paint";
    }
    return cameraStatus === "active"
      ? handsDetected > 0
        ? `${handsDetected} ${handsDetected === 1 ? "hand" : "hands"} active · pinch to repeat`
        : "Wave hand over notes or use keys A-K"
      : "Tap notes, drag, or press A-K on keyboard";
  })();

  return (
    <div className="flex flex-col gap-3">
      <div className="relative overflow-hidden rounded-2xl border border-[#E7DFD3] bg-[#FAF7F2] shadow-sm">
        <video
          ref={videoRef}
          playsInline
          muted
          className="pointer-events-none absolute h-px w-px opacity-0"
        />

        {cameraStatus !== "active" && (
          <img
            src={giftCoverImg}
            alt="Cozy illustrated microphone with cherry blossoms"
            referrerPolicy="no-referrer"
            className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-20"
          />
        )}

        <canvas
          ref={canvasRef}
          onPointerDown={(e) => handlePointer(e, true)}
          onPointerMove={(e) => handlePointer(e, false)}
          onPointerUp={() => {
            pointerDownRef.current = false;
            pointerLastZoneRef.current = null;
            pointerStrokeIdxRef.current = null;
          }}
          onPointerLeave={() => {
            pointerDownRef.current = false;
            pointerLastZoneRef.current = null;
            pointerStrokeIdxRef.current = null;
          }}
          className="relative z-10 block aspect-[4/4.2] w-full cursor-crosshair touch-none sm:aspect-[16/10]"
        />

        {/* Center Start CTA for Memory Echo when idle/lost */}
        {activity === "memory" &&
          (memoryPhase === "idle" || memoryPhase === "lost") && (
            <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center">
              <button
                type="button"
                onClick={startMemoryGame}
                className="pointer-events-auto flex min-h-[44px] items-center gap-2 rounded-2xl bg-[#261E2B] px-5 py-3 text-sm font-semibold text-white shadow-lg transition hover:bg-[#3A2F42]"
              >
                <Play className="h-4 w-4 fill-current" />
                {memoryPhase === "lost"
                  ? `Play Again (Reached Round ${memoryRound})`
                  : "Start Memory Echo"}
              </button>
            </div>
          )}

        {/* Bottom-left stage helper & score */}
        <div className="pointer-events-none absolute bottom-3 left-3 z-20 flex max-w-[calc(100%-24px)] items-center gap-2 rounded-xl bg-[#261E2B]/82 px-3 py-2 text-xs text-white backdrop-blur-sm">
          <span className="flex min-w-0 items-center gap-1.5 truncate font-medium">
            {cameraStatus === "active" ? (
              <Hand className="h-3.5 w-3.5 shrink-0 text-[#F9A8D4]" />
            ) : (
              <MousePointerClick className="h-3.5 w-3.5 shrink-0 text-[#FCD34D]" />
            )}
            <span className="truncate">{stageInstruction}</span>
          </span>

          {activity === "music" && lastPlayedLabel && (
            <>
              <span aria-hidden="true" className="text-white/40">
                ·
              </span>
              <span className="shrink-0 font-mono font-semibold text-[#FCD34D]">
                {lastPlayedLabel}
              </span>
            </>
          )}

          {(activity === "starcatcher" || activity === "bubbles") && (
            <>
              <span aria-hidden="true" className="text-white/40">
                ·
              </span>
              <span className="shrink-0 font-mono font-semibold text-[#FCD34D] tabular-nums">
                {gameScore}
                {gameCombo > 1 ? ` (${gameCombo}x)` : ""}
              </span>
            </>
          )}

          {activity === "memory" && memoryRound > 0 && (
            <>
              <span aria-hidden="true" className="text-white/40">
                ·
              </span>
              <span className="shrink-0 font-mono font-semibold text-[#FCD34D] tabular-nums">
                Round {memoryRound}
              </span>
            </>
          )}
        </div>

        {/* Top-right controls */}
        <div className="absolute top-3 right-3 z-20 flex items-center gap-2">
          {activity === "doodle" && (
            <button
              type="button"
              onClick={handleClearDoodle}
              className="flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/25 bg-[#261E2B]/75 px-3 py-2 text-xs font-medium text-white backdrop-blur-sm transition hover:bg-[#261E2B] sm:min-h-0"
            >
              <Eraser className="h-3.5 w-3.5" />
              <span>Clear</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleSaveSnapshot}
            title="Save picture"
            className="flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/25 bg-[#261E2B]/75 px-3 py-2 text-xs font-medium text-white backdrop-blur-sm transition hover:bg-[#261E2B] sm:min-h-0"
          >
            <Download className="h-3.5 w-3.5" />
            <span className="hidden sm:inline whitespace-nowrap">Snapshot</span>
          </button>

          {cameraStatus === "active" ? (
            <button
              type="button"
              onClick={stopCamera}
              className="flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#E14D7A] px-3 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-[#C83B68] whitespace-nowrap sm:min-h-0 sm:px-3.5"
            >
              <CameraOff className="h-3.5 w-3.5" />
              <span>Stop</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={startCamera}
              disabled={cameraStatus === "loading"}
              className="flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#D9467A] px-3 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-[#BE3566] disabled:opacity-60 whitespace-nowrap sm:min-h-0 sm:px-3.5"
            >
              {cameraStatus === "loading" ? (
                <>
                  <Sparkles className="h-3.5 w-3.5 animate-spin" />
                  <span>Starting...</span>
                </>
              ) : (
                <>
                  <Camera className="h-3.5 w-3.5" />
                  <span>Hand Cam</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>

      {/* Cute Sticker Stamp Bar for Mouse / Mobile / Keyboard in Air Doodle mode */}
      {activity === "doodle" && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#E7DFD3] bg-white px-4 py-2.5 shadow-xs">
          <span className="flex items-center gap-1.5 text-xs font-semibold text-[#6E6275]">
            <Keyboard className="hidden h-3.5 w-3.5 sm:inline" />
            Tap to drop cute stickers:
          </span>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => handleStampSticker("heart")}
              className="flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#E7DFD3] bg-[#FAF7F2] px-3 py-1.5 text-xs font-semibold text-[#261E2B] hover:border-[#D9467A] hover:bg-[#FFF5F8] sm:min-h-0"
            >
              <Heart className="h-3.5 w-3.5 text-[#E14D7A]" />
              Heart
            </button>
            <button
              type="button"
              onClick={() => handleStampSticker("star")}
              className="flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#E7DFD3] bg-[#FAF7F2] px-3 py-1.5 text-xs font-semibold text-[#261E2B] hover:border-[#F59E0B] hover:bg-[#FFFBEB] sm:min-h-0"
            >
              <Star className="h-3.5 w-3.5 text-[#F59E0B]" />
              Star
            </button>
            <button
              type="button"
              onClick={() => handleStampSticker("flower")}
              className="flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#E7DFD3] bg-[#FAF7F2] px-3 py-1.5 text-xs font-semibold text-[#261E2B] hover:border-[#EC4899] hover:bg-[#FDF2F8] sm:min-h-0"
            >
              <Flower2 className="h-3.5 w-3.5 text-[#EC4899]" />
              Flower
            </button>
            <button
              type="button"
              onClick={() => handleStampSticker("note")}
              className="flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#E7DFD3] bg-[#FAF7F2] px-3 py-1.5 text-xs font-semibold text-[#261E2B] hover:border-[#0EA5E9] hover:bg-[#F0F9FF] sm:min-h-0"
            >
              <Music className="h-3.5 w-3.5 text-[#0EA5E9]" />
              Note
            </button>
          </div>
        </div>
      )}

      {cameraStatus === "error" && cameraError && (
        <div className="rounded-xl border border-[#F3D2DB] bg-[#FFF5F8] px-4 py-2.5 text-xs text-[#9F204B]">
          No camera right now ({cameraError}) — you can play everything with
          touch, mouse, or keyboard!
        </div>
      )}
    </div>
  );
};
