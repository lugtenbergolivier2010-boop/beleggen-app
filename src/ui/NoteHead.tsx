import type { CSSProperties, ReactNode } from "react";
import { Engraving } from "./Engraving";

interface Props { light?: string; glyph: string; /** Without the status bar. */ height: number; size?: number; y?: number; className?: string; beat?: string; children: ReactNode }

/** The top of a screen as one large banknote, with the sign on the right and clear of the status bar. */
export function NoteHead({ light, glyph, height, size = 0.98, y, className = "", beat, children }: Props) {
  return (
    <header className={`noteHead ${className}`} style={{ "--tall": `${height}px` } as CSSProperties}>
      <Engraving alive below beat={beat} glyph={glyph} light={light} size={size} x={0.79} y={y} fade="left" />
      {children}
    </header>
  );
}
