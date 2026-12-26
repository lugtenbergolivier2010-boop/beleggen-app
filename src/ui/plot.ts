import { rise, riseAt, type Line, type View } from "../calc/view";
import { still } from "./motion";

/** Radius of the coin on the line. */
export const COIN = 15;
/** Room around the lines: the page margin at the sides, the coin and a label above, a label below. */
const SIDE = 20, TOP = 50, BOTTOM = 44, DATES = 20;
const ZOOM = 0.75, NUDGE = 0.35; // seconds
const HATCH = 4;
const INK = "#FFFFFF", SOFT = "#A7B1C8";
/** Gain and loss, also told apart by most people who cannot see red and green. The same as in styles.css. */
export const GOOD = "#56E39F", BAD = "#FF5F57";

export interface Domain { x0: number; x1: number; y0: number; y1: number; /** Latest value: zooming keeps an eye on it. */ now: number }

export function fit(v: View): Domain {
  const first = v.moments[0]!, last = v.moments.at(-1)!;
  let y0 = Infinity, y1 = -Infinity;
  for (const m of v.moments) { const a = rise(m, "main"), b = rise(m, "other"); y0 = Math.min(y0, a, b); y1 = Math.max(y1, a, b); }
  // Moves of a few cents must not look like mountains.
  const least = Math.max(0.01, last.main * 0.004), short = Math.max(0, least - (y1 - y0)) / 2;
  return { x0: first.x, x1: last.x, y0: y0 - short, y1: y1 + short, now: rise(last, "main") };
}

const lerp = (a: number, b: number, e: number) => a + (b - a) * e;
const grow = (a: number, b: number, e: number) => a * (b / a) ** e;

/** Part of the way from one domain to another, as an even zoom that keeps hold of the latest value. */
export function between(a: Domain, b: Domain, e: number): Domain {
  if (e >= 1) return b;
  const x1 = lerp(a.x1, b.x1, e), now = lerp(a.now, b.now, e);
  const ySpan = grow(a.y1 - a.y0, b.y1 - b.y0, e);
  const y0 = now - lerp((a.now - a.y0) / (a.y1 - a.y0), (b.now - b.y0) / (b.y1 - b.y0), e) * ySpan;
  return { x0: x1 - grow(a.x1 - a.x0, b.x1 - b.x0, e), x1, y0, y1: y0 + ySpan, now };
}

export interface Scale { x: (t: number) => number; t: (px: number) => number; y: (v: number) => number; left: number; right: number; floor: number }
export function scale(d: Domain, w: number, h: number): Scale {
  const wide = (w - 2 * SIDE) / (d.x1 - d.x0), high = (h - TOP - BOTTOM) / (d.y1 - d.y0);
  return {
    x: (t) => SIDE + (t - d.x0) * wide, t: (px) => d.x0 + (px - SIDE) / wide, y: (v) => TOP + (d.y1 - v) * high,
    left: SIDE, right: w - SIDE, floor: h,
  };
}

/**
 * How far to lift a view so that it ends at the latest value of a domain. Views count from their own start, but what
 * prices did between any moment and now is the same in all of them: lifted like this, two ranges lie on top of each other.
 */
export const lift = (d: Domain, v: View): number => d.now - rise(v.moments.at(-1)!, "main");

/** Height of the centre of a coin that lies on a line at `cx`: it rolls over tops and does not fall into cracks. */
export function rest(cx: number, r: number, line: (px: number) => number): number {
  let y = Infinity;
  for (let d = -r; d <= r; d++) y = Math.min(y, line(cx + d) - Math.sqrt(r * r - d * d));
  return y;
}

const ease = (e: number) => (e < 0.5 ? 4 * e ** 3 : 1 - (2 - 2 * e) ** 3 / 2);
const soft = (e: number) => { const k = Math.min(1, Math.max(0, (e - 0.1) / 0.7)); return k * k * (3 - 2 * k); };

/** Draws the lines and rolls the coin over them. React only says what to show. */
export class Plot {
  private view: View | null = null;
  private old: View | null = null;
  private from!: Domain;
  private to!: Domain;
  private e = 1;
  private time = ZOOM;
  private w = 0;
  private h = 0;
  private aimed: number | null = null;
  private finger: number | null = null;
  private arrived = 1;
  private coinX = NaN;
  private id = 0;
  private before = 0;

  constructor(private canvas: HTMLCanvasElement, private coin: HTMLElement, private box: HTMLElement, private dashed: boolean) {}

  show(view: View, zoom: boolean) {
    const now = this.view && between(this.from, this.to, ease(this.e));
    this.old = zoom ? this.view : null;
    this.view = view;
    this.to = fit(view);
    this.from = now ?? this.to;
    this.e = now && !still() ? 0 : 1;
    this.time = zoom ? ZOOM : NUDGE;
    this.ask();
  }
  size(w: number, h: number) {
    const dpr = Math.min(3, devicePixelRatio);
    this.w = w; this.h = h;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.coinX = NaN;
    this.step(performance.now());
  }
  /** Trading time the coin rolls to, null for now. */
  aim(t: number | null) { this.aimed = t; this.ask(); }
  /** The coin follows a finger, until null. */
  hold(px: number | null) { this.finger = px; this.ask(); }
  /** How far the page has come into view. The coin draws the line on its way in. */
  arrive(p: number) { this.arrived = p; this.ask(); }
  stop() { cancelAnimationFrame(this.id); this.id = -1; }

  private ask() {
    if (this.id !== 0) return;
    if (performance.now() - this.before > 100) this.before = 0;
    this.id = requestAnimationFrame((n) => { this.id = 0; this.step(n); });
  }

  private step(now: number) {
    const { view, w, h } = this;
    if (!view || !w || !h) return;
    const dt = Math.min(0.034, this.before ? (now - this.before) / 1000 : 0.016);
    this.before = now;
    if (this.e < 1) { this.e = Math.min(1, this.e + dt / this.time); if (this.e === 1) this.old = null; }
    const d = between(this.from, this.to, ease(this.e)), s = scale(d, w, h), up = lift(d, view);
    const goal = Math.min(s.right, Math.max(s.left, this.finger ?? (this.aimed === null ? s.right : s.x(this.aimed))));
    const was = this.coinX, arriving = this.arrived < 1;
    if (arriving) this.coinX = s.left + (goal - s.left) * this.arrived;
    else if (Number.isNaN(was) || still() || this.finger !== null) this.coinX = goal;
    else {
      const go = (goal - was) * (1 - Math.exp(-dt * 10)), most = 1100 * dt;
      this.coinX = Math.abs(goal - was) < 0.3 ? goal : was + Math.max(-most, Math.min(most, go));
    }
    const line = (px: number) => s.y(riseAt(view, s.t(px), "main") + up);
    // Next to a cliff it may sink in a little, so it stays close to the value it stands for.
    const y = Math.max(rest(this.coinX, COIN, line), line(this.coinX) - COIN - 9) - 1;
    // One turn for each circumference travelled, and upright at the end of the line.
    this.coin.style.transform = `translate(${this.coinX - COIN}px, ${y - COIN}px) rotate(${still() ? 0 : (this.coinX - s.right) / COIN}rad)`;
    this.draw(d, s, arriving);
    const busy = this.e < 1 || (!arriving && this.coinX !== goal);
    this.box.toggleAttribute("data-moving", this.e < 1 || arriving);
    if (busy) this.ask();
  }

  private draw(d: Domain, s: Scale, arriving: boolean) {
    const g = this.canvas.getContext("2d")!, dpr = this.canvas.width / this.w;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, this.w, this.h);
    g.save();
    g.beginPath();
    g.rect(s.left - 1, 0, (arriving ? this.coinX : s.right) - s.left + 2, this.h);
    g.clip();
    const k = this.old ? soft(this.e) : 1;
    if (this.old && k < 1) this.layer(g, this.old, d, s, 1 - k, dpr);
    this.layer(g, this.view!, d, s, k, dpr);
    g.restore();
    if (arriving) return;
    const y = s.y(riseAt(this.view!, s.t(this.coinX), "main") + lift(d, this.view!)), x = Math.round(this.coinX * dpr) / dpr;
    if (this.coinX < s.right - 0.5) {
      // What came after the chosen moment steps back.
      g.globalCompositeOperation = "destination-out";
      g.fillStyle = "rgb(0 0 0 / .66)";
      g.fillRect(this.coinX, 0, this.w - this.coinX, this.h);
      g.globalCompositeOperation = "source-over";
      g.fillStyle = SOFT;
      g.fillRect(x - 0.5, y, 1, s.floor - DATES - y);
    }
    g.fillStyle = "#000"; g.beginPath(); g.arc(this.coinX, y, 5.5, 0, 7); g.fill();
    g.fillStyle = INK; g.beginPath(); g.arc(this.coinX, y, 3.5, 0, 7); g.fill();
  }

  private layer(g: CanvasRenderingContext2D, v: View, d: Domain, s: Scale, alpha: number, dpr: number) {
    if (alpha <= 0) return;
    g.globalAlpha = alpha;
    const up = lift(d, v);
    // Engraved shading between both lines: what was won or lost.
    const won = new Path2D(), lost = new Path2D();
    for (let px = s.left + HATCH / 2; px < s.right; px += HATCH) {
      const x = (Math.round(px * dpr) + 0.5) / dpr, t = s.t(px), a = s.y(riseAt(v, t, "main") + up), b = s.y(riseAt(v, t, "other") + up);
      if (Math.abs(b - a) < 3.5) continue;
      const path = a < b ? won : lost, gap = Math.sign(b - a) * 2;
      path.moveTo(x, a + gap);
      path.lineTo(x, b - gap / 2);
    }
    g.lineWidth = 1;
    g.strokeStyle = GOOD; g.stroke(won);
    g.strokeStyle = BAD; g.stroke(lost);

    const line = (which: Line) => {
      const path = new Path2D(), m = v.moments;
      for (let i = 0; i < m.length; i++) {
        // Skip what lies left of the plot, up to the last point before it.
        if (i + 1 < m.length && s.x(m[i + 1]!.x) < s.left) continue;
        path.lineTo(s.x(m[i]!.x), s.y(rise(m[i]!, which) + up));
      }
      return path;
    };
    g.lineJoin = "round";
    g.strokeStyle = SOFT; g.lineWidth = 1.5;
    if (this.dashed) g.setLineDash([5, 4]);
    g.stroke(line("other"));
    g.setLineDash([]);
    g.strokeStyle = INK; g.lineWidth = 2;
    g.stroke(line("main"));
    g.globalAlpha = 1;
  }
}
