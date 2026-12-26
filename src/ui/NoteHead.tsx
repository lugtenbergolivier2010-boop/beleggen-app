import type { ReactNode } from "react";
import { Engraving } from "./Engraving";

interface Props { color: string; glyph: string; height: number; className?: string; beat?: string; beside?: boolean; children: ReactNode }

/** The top of a screen as one large banknote. */
export function NoteHead({ color, glyph, height, className = "", beat, beside, children }: Props) {
  return (
    <header className={`noteHead ${className}`} style={{ background: color, minHeight: height }}>
      {beside
        ? <Engraving alive beat={beat} glyph={glyph} inks={[{ color: "#000", share: 1 }]} height={height} size={height * 0.98} x={0.77} gap={5.5} fade="left" />
        : <Engraving alive glyph={glyph} inks={[{ color: "#000", share: 1 }]} height={height * 0.7} size={height * 0.6} y={0.44} fade="bottom" />}
      {children}
    </header>
  );
}
