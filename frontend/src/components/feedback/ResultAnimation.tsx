"use client";

import React from "react";
import { Clock } from "lucide-react";

type Kind = "success" | "failed" | "pending";

const CONFETTI = ["#EA89B1", "#FBBC3E", "#54D1CA", "#0A182E", "#D46995"];

/** Falling confetti behind a success result. Decorative; hidden for reduced motion. */
export const Confetti: React.FC<{ count?: number }> = ({ count = 24 }) => (
  <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
    {Array.from({ length: count }).map((_, i) => (
      <span
        key={i}
        className="ls-fall absolute top-0"
        style={{
          left: `${(i * 37) % 100}%`,
          width: 8 + (i % 3) * 3,
          height: i % 2 ? 12 : 8,
          borderRadius: i % 3 ? 2 : 999,
          background: CONFETTI[i % CONFETTI.length],
          animationDelay: `${((i * 0.23) % 3).toFixed(2)}s`,
        }}
      />
    ))}
  </div>
);

/**
 * Animated result mark for payments and orders: a pink circle that pops in and draws a check (success),
 * a red cross that shakes (failed) or a clock (pending). Animations stop for prefers-reduced-motion.
 */
export const ResultAnimation: React.FC<{ kind: Kind; size?: number; label: string }> = ({ kind, size = 112, label }) => {
  if (kind === "success") {
    return (
      <div className="relative mx-auto" style={{ width: size, height: size }} role="img" aria-label={label}>
        <span className="ls-ring absolute inset-0 rounded-full bg-ls-pink" />
        <span className="ls-pop absolute inset-0 rounded-full bg-ls-pink flex items-center justify-center shadow-[0_16px_40px_rgba(234,137,177,0.45)]">
          <svg width={size * 0.5} height={size * 0.5} viewBox="0 0 24 24" fill="none" stroke="#0A182E" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path className="ls-draw" d="M5 12.5 10 17.5 19.5 7" />
          </svg>
        </span>
      </div>
    );
  }
  if (kind === "failed") {
    return (
      <div className="ls-shake mx-auto rounded-full bg-[#F2D9DE] flex items-center justify-center" style={{ width: size, height: size }} role="img" aria-label={label}>
        <span className="rounded-full bg-[#A3243F] flex items-center justify-center" style={{ width: size * 0.72, height: size * 0.72 }}>
          <svg width={size * 0.36} height={size * 0.36} viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth="3" strokeLinecap="round" aria-hidden="true">
            <path d="M6 6l12 12M18 6 6 18" />
          </svg>
        </span>
      </div>
    );
  }
  return (
    <div className="ls-pop mx-auto rounded-full bg-[#F0E9DF] text-[#7F5210] flex items-center justify-center" style={{ width: size, height: size }} role="img" aria-label={label}>
      <Clock style={{ width: size * 0.45, height: size * 0.45 }} aria-hidden="true" />
    </div>
  );
};
