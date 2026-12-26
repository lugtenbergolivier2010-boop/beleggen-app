import { useContext, useEffect, useRef } from "react";
import { DeckContext, still } from "./motion";
import { AQUA } from "./notes";
import { lit, relief, type Relief } from "./relief";

const LINE = "#4F7DFF";

interface Props {
  glyph: string;
  /** Colour of the light on the sign. */
  light?: string;
  /** Size of the sign as a part of the box, and its centre as a part of the width and height. */
  size?: number;
  x?: number;
  y?: number;
  gap?: number;
  /** Puts the sign in the middle of the room above the words that follow, as large as fits there. */
  above?: boolean;
  /** Lines dissolve towards this side, where text sits. */
  fade?: "bottom" | "left";
  /** Sways with swiping, gives way under a finger and ripples after a tap. */
  alive?: boolean;
  /** Sends a ripple out from the sign each time this changes. */
  beat?: string;
}

interface Cloth {
  phase: number; rise: number; sway: number;
  /** Coarser lines while the page moves fast, too brief to see. */
  quick: boolean;
  finger: { x: number; y: number; press: number };
  ripples: { x: number; y: number; age: number }[];
}

/** Left of this part of the width nothing is drawn when fading left. */
const GONE = 0.3;

/** How far the cloth is pushed up at a point by the finger and by ripples. */
function push(c: Cloth, x: number, y: number): number {
  let up = 0;
  if (Math.abs(c.finger.press) > 0.01) {
    const r2 = (x - c.finger.x) ** 2 + (y - c.finger.y) ** 2;
    up += 30 * c.finger.press * Math.exp(-r2 / 5200);
  }
  for (const r of c.ripples) {
    const d = Math.hypot(x - r.x, y - r.y) - 330 * r.age;
    if (Math.abs(d) < 90) up += 13 * Math.exp(-2.1 * r.age - (d / 38) ** 2) * Math.cos(d / 11);
  }
  return up;
}

function draw(el: HTMLCanvasElement, p: Props, at: Relief, shine: HTMLCanvasElement, width: number, height: number, c: Cloth) {
  const g = el.getContext("2d")!;
  const dpr = el.width / width, gap = p.gap ?? 4.6;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, width, height);
  const rows = Math.ceil(height / gap) + 6;
  g.fillStyle = LINE;
  const [bl, bt, br, bb] = at.box;
  const step = c.quick ? 5 : 2.5;
  const moving = c.ripples.length > 0 || Math.abs(c.finger.press) > 0.01;
  for (let r = -3; r < rows; r++) {
    const base = r * gap;
    const top: number[] = [], bottom: number[] = [], xs: number[] = [];
    for (let x = -4; x <= width + 4; x += step) {
      const a = x / 58 + base / 41 + c.phase, b = x / 31 - base / 23 - c.phase * 1.6;
      const y = base + (6 + c.sway) * Math.sin(a) + (3 + c.sway * 0.5) * Math.sin(b);
      if (p.fade === "left" && x < width * GONE) continue;
      const high = gap * 1.5 * c.rise;
      const inside = x > bl && x < br && y > bt - gap && y < bb;
      const lift = inside ? at.hill(x, y) * high : 0;
      const bump = moving ? push(c, x, y) : 0;
      // Room to the next line, so thick lines never run into each other.
      const room = 1 + (6 / 41) * Math.cos(a) - (3 / 23) * Math.cos(b) + (lift - (inside ? at.hill(x, y + gap) * high : 0) + (moving ? bump - push(c, x, y + gap) : 0)) / gap;
      const half = (0.28 + (inside ? at.edge(x, y - lift * 0.4) * c.rise * gap * 0.43 * Math.min(1.2, Math.max(0.35, room)) : 0) + Math.min(1.2, Math.abs(bump) * 0.04));
      xs.push(x); top.push(y - lift - bump - half); bottom.push(y - lift - bump + half);
    }
    g.beginPath();
    for (let i = 0; i < xs.length; i++) g.lineTo(xs[i]!, top[i]!);
    for (let i = xs.length - 1; i >= 0; i--) g.lineTo(xs[i]!, bottom[i]!);
    g.fill();
  }
  // The light only falls on what is drawn.
  g.globalCompositeOperation = "source-atop";
  g.globalAlpha = Math.min(1, Math.max(0, c.rise));
  g.drawImage(shine, 0, -gap * c.rise, width, height);
  g.globalAlpha = 1;
  g.globalCompositeOperation = "source-over";
  if (!p.fade) return;
  const mist = p.fade === "left" ? g.createLinearGradient(width * 0.86, 0, width * GONE, 0) : g.createLinearGradient(0, height * 0.5, 0, height);
  // Eased like light falling off, so no edge is visible.
  for (let i = 0; i <= 8; i++) mist.addColorStop(i / 8, `rgb(0 0 0 / ${(0.5 + 0.5 * Math.cos((Math.PI * i) / 8)).toFixed(3)})`);
  g.globalCompositeOperation = "destination-in";
  g.fillStyle = mist;
  g.fillRect(0, 0, width, height);
  g.globalCompositeOperation = "source-over";
}

/** A currency sign drawn only with fine lines, the way banknotes are engraved. */
export function Engraving(p: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  const cloth = useRef<Cloth>({ phase: 0.6, rise: 0, sway: 0, quick: false, finger: { x: 0, y: 0, press: 0 }, ripples: [] });
  const wake = useRef(() => {});
  const middle = useRef(0.5);
  const deck = useContext(DeckContext);
  const key = JSON.stringify({ ...p, beat: undefined });

  useEffect(() => {
    const el = ref.current!, c = cloth.current, calm = still() || !p.alive;
    let frame = 0, gone = false, at: Relief | null = null, shine: HTMLCanvasElement | null = null, width = 0, height = 0, before = 0;
    let swaySpeed = 0, pressSpeed = 0, down = false, seen = true;
    if (calm) c.rise = 1;

    const step = (now: number) => {
      frame = 0;
      if (!at || !shine || gone) return;
      const dt = Math.min(0.032, (now - before) / 1000 || 0.016);
      before = now;
      if (!calm) {
        c.rise += (1 - c.rise) * Math.min(1, dt * 4.2);
        if (c.rise > 0.997) c.rise = 1;
        // Springs: the cloth swings after a scroll, and comes back up after a finger.
        swaySpeed += (-90 * c.sway - 5 * swaySpeed) * dt;
        c.sway += swaySpeed * dt;
        pressSpeed += (260 * ((down ? 1 : 0) - c.finger.press) - 13 * pressSpeed) * dt;
        c.finger.press += pressSpeed * dt;
        c.phase = 0.6 + (deck?.position ?? 0) * 2.6 + (1 - c.rise) * 1.6;
        for (const r of c.ripples) r.age += dt;
        c.ripples = c.ripples.filter((r) => r.age < 2);
      }
      c.quick = Math.abs(swaySpeed) > 25;
      draw(el, p, at, shine, width, height, c);
      const busy = !calm && seen && (c.rise < 1 || down || c.ripples.length > 0
        || Math.abs(c.sway) + Math.abs(swaySpeed) > 0.05 || Math.abs(c.finger.press) + Math.abs(pressSpeed) > 0.02);
      if (busy) ask();
    };
    /** A sign on another page rests, and rises again when its page comes in. */
    const look = () => {
      const box = el.getBoundingClientRect();
      seen = box.right > 0 && box.left < innerWidth;
      if (!seen) { c.sway = swaySpeed = 0; c.ripples = []; }
    };
    const ask = () => { if (!frame) { if (performance.now() - before > 100) before = 0; frame = requestAnimationFrame(step); } };
    wake.current = ask;
    const size = () => {
      width = el.clientWidth;
      height = el.clientHeight;
      if (!width || !height) return;
      const dpr = Math.min(3, devicePixelRatio);
      el.width = Math.round(width * dpr);
      el.height = Math.round(height * dpr);
      const room = p.above ? (el.nextElementSibling as HTMLElement).offsetTop : height;
      const lid = p.above ? Math.max(0, parseFloat(getComputedStyle(el.parentElement!).paddingTop) - 21) : 0;
      const y = middle.current = p.above ? (lid + (room - lid) * 0.52) / height : p.y ?? 0.5;
      const full = (p.size ?? 0.9) * Math.min(p.above ? (room - lid - 26) * 1.45 : height, width * 1.02);
      at = relief(p.glyph, full, width, height, p.x ?? 0.5, y);
      shine = lit(at, width, height, p.light ?? AQUA);
      look();
      draw(el, p, at, shine, width, height, c);
      ask();
    };
    const onDeck = (_: number, moved: number) => {
      look();
      if (!seen) return;
      swaySpeed += Math.max(-60, Math.min(60, moved * 900));
      ask();
    };
    const place = (e: PointerEvent) => {
      const box = el.getBoundingClientRect();
      c.finger.x = e.clientX - box.left;
      c.finger.y = e.clientY - box.top;
    };
    const onDown = (e: PointerEvent) => { place(e); down = true; c.ripples = [...c.ripples.slice(-3), { x: c.finger.x, y: c.finger.y, age: 0 }]; ask(); };
    const onMove = (e: PointerEvent) => { if (down || e.pointerType === "mouse") { place(e); down = true; ask(); } };
    const onUp = () => { down = false; ask(); };

    const watch = new ResizeObserver(size);
    void document.fonts.load('800 100px "Archivo Variable"', p.glyph).catch(() => []).then(() => { if (!gone) watch.observe(el); });
    const leave = calm ? undefined : deck?.listen(onDeck);
    if (!calm) {
      el.addEventListener("pointerdown", onDown);
      el.addEventListener("pointermove", onMove);
      for (const t of ["pointerup", "pointercancel", "pointerleave"] as const) el.addEventListener(t, onUp);
    }
    return () => {
      gone = true;
      cancelAnimationFrame(frame);
      watch.disconnect();
      leave?.();
      el.removeEventListener("pointerdown", onDown);
      el.removeEventListener("pointermove", onMove);
      for (const t of ["pointerup", "pointercancel", "pointerleave"] as const) el.removeEventListener(t, onUp);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, deck]);

  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    if (still() || !p.alive) return;
    const c = cloth.current, w = ref.current!.clientWidth, h = ref.current!.clientHeight;
    c.ripples = [...c.ripples.slice(-2), { x: w * (p.x ?? 0.5), y: h * middle.current, age: 0 }];
    wake.current();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.beat]);

  return <canvas ref={ref} className={p.alive ? "engraving alive" : "engraving"} aria-hidden="true" />;
}
