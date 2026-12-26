import type { ReactNode } from "react";
import { Engraving } from "./Engraving";

interface Props { light?: string; glyph: string; /** Height as a part of the width: a golden rectangle, or half as tall for a small heading. */ shape?: "golden" | "low"; size?: number; y?: number; beat?: string; children: ReactNode }

/** The top of a screen as one large banknote: words on the wide side of the golden cut, the sign on the narrow side. */
export function NoteHead({ light, glyph, shape = "golden", size = 0.9, y, beat, children }: Props) {
  return (
    <header className={`card noteHead ${shape}`}>
      <Engraving alive beat={beat} glyph={glyph} light={light} size={size} x={0.809} y={y} fade="left" />
      {children}
    </header>
  );
}
