import React from "react";

interface CuteBuddyProps {
  mood: "cozy" | "singing" | "cheering";
  speech: string;
}

export const CuteBuddy: React.FC<CuteBuddyProps> = ({ mood, speech }) => {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-[#E7DFD3] bg-[#FAF7F2] p-3">
      {/* Custom SVG Cloud-Songbird Mascot */}
      <div
        className={`relative flex h-14 w-16 shrink-0 items-center justify-center transition-transform duration-200 ${
          mood === "cheering"
            ? "-translate-y-1 scale-105"
            : mood === "singing"
            ? "scale-[1.03]"
            : ""
        }`}
      >
        <svg
          viewBox="0 0 80 68"
          className="h-14 w-16"
          aria-hidden="true"
        >
          {/* Soft cloud body */}
          <path
            d="M18 52 C8 52 5 42 12 35 C10 24 21 17 31 21 C36 12 52 13 56 23 C67 22 73 34 66 43 C70 50 63 54 54 54 Z"
            fill="#FFFFFF"
            stroke="#E7DFD3"
            strokeWidth="2.5"
          />
          {/* Little music crest */}
          <path
            d="M40 16 C40 9 47 7 49 12"
            fill="none"
            stroke="#D9467A"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
          <circle cx="38" cy="17" r="2.6" fill="#D9467A" />

          {/* Rosy cheeks */}
          <ellipse cx="25" cy="39" rx="4.2" ry="2.6" fill="#F9A8D4" opacity="0.75" />
          <ellipse cx="53" cy="39" rx="4.2" ry="2.6" fill="#F9A8D4" opacity="0.75" />

          {/* Eyes */}
          {mood === "cheering" ? (
            <>
              <path
                d="M27 33 Q30 29 33 33"
                fill="none"
                stroke="#261E2B"
                strokeWidth="2.3"
                strokeLinecap="round"
              />
              <path
                d="M45 33 Q48 29 51 33"
                fill="none"
                stroke="#261E2B"
                strokeWidth="2.3"
                strokeLinecap="round"
              />
            </>
          ) : (
            <>
              <circle cx="30" cy="33" r="2.6" fill="#261E2B" />
              <circle cx="48" cy="33" r="2.6" fill="#261E2B" />
              <circle cx="31" cy="32" r="0.9" fill="#FFFFFF" />
              <circle cx="49" cy="32" r="0.9" fill="#FFFFFF" />
            </>
          )}

          {/* Mouth */}
          {mood === "singing" ? (
            <ellipse cx="39" cy="41" rx="3.2" ry="4.2" fill="#D9467A" />
          ) : mood === "cheering" ? (
            <path
              d="M34 39 Q39 46 44 39"
              fill="none"
              stroke="#261E2B"
              strokeWidth="2.2"
              strokeLinecap="round"
            />
          ) : (
            <path
              d="M35 39 Q39 43 43 39"
              fill="none"
              stroke="#261E2B"
              strokeWidth="2.2"
              strokeLinecap="round"
            />
          )}
        </svg>
      </div>

      <div className="min-w-0 flex-1">
        <div className="text-xs font-semibold text-[#D9467A]">
          Little Cloud Buddy
        </div>
        <div className="mt-0.5 text-sm font-medium text-[#261E2B]">
          {speech}
        </div>
      </div>
    </div>
  );
};
