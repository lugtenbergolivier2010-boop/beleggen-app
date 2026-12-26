import { useContext, useEffect, useRef, useState } from "react";
import { coinCounts, coinWorth, stepCoins, tip, type Coin } from "../calc/coins";
import type { Holding } from "../calc/portfolio";
import { cash } from "./format";
import { DeckContext, still } from "./motion";
import { sign } from "./notes";

type Tilt = typeof DeviceOrientationEvent & { requestPermission?: () => Promise<string> };

function paint(g: CanvasRenderingContext2D, c: Coin) {
  g.save();
  g.translate(c.x, c.y);
  g.fillStyle = "#0F2468";
  g.beginPath(); g.arc(0, 0, c.r - 0.6, 0, 7); g.fill();
  g.strokeStyle = c.color;
  g.lineWidth = 1.5; g.beginPath(); g.arc(0, 0, c.r - 1.4, 0, 7); g.stroke();
  // The light comes from above and does not turn with the coin.
  g.lineWidth = c.r * 0.09;
  g.strokeStyle = "rgb(255 255 255 / .75)"; g.beginPath(); g.arc(0, 0, c.r * 0.93, 3.6, 5.8); g.stroke();
  g.strokeStyle = "rgb(0 0 0 / .3)"; g.beginPath(); g.arc(0, 0, c.r * 0.93, 0.4, 2.7); g.stroke();
  g.rotate(c.angle);
  g.globalAlpha = 0.5; g.strokeStyle = c.color;
  g.lineWidth = 1; g.beginPath(); g.arc(0, 0, c.r * 0.76, 0, 7); g.stroke();
  g.globalAlpha = 1; g.fillStyle = c.color;
  g.font = `800 ${c.r * 1.12}px "Archivo Variable", sans-serif`;
  g.textAlign = "center";
  const m = g.measureText(c.mark);
  g.fillText(c.mark, 0, (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2);
  g.restore();
}

/** The whole portfolio as a pile of coins that falls in, rolls and can be thrown. */
export function Coins({ open, lights }: { open: Holding[]; lights: Record<string, string> }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const priced = open.filter((h) => h.value);
  const total = priced.reduce((s, h) => s + h.value!, 0);
  const worth = coinWorth(total);
  const counts = coinCounts(priced.map((h) => h.value!), worth);
  const key = priced.map((h, i) => `${h.instrument.id}:${counts[i]}`).join();
  const gravity = useRef({ x: 0, y: 1 });
  const wake = useRef(() => {});
  const deck = useContext(DeckContext);
  const [tilt, setTilt] = useState<"off" | "on" | "refused">("off");

  useEffect(() => {
    const el = ref.current;
    if (!el) return; // no prices yet, so no coins
    const g = el.getContext("2d")!, w = el.clientWidth, H = el.clientHeight;
    const dpr = Math.min(3, devicePixelRatio);
    el.width = w * dpr; el.height = H * dpr;
    g.scale(dpr, dpr);
    const n = counts.reduce((a, b) => a + b, 0);
    const r = Math.min(46, Math.sqrt((w * H * 0.46) / Math.max(n, 1) / Math.PI));
    const coins: Coin[] = priced.flatMap((h, i) => Array.from({ length: counts[i]! }, () => ({
      x: 0, y: 0, vx: 0, vy: 0, r, angle: 0, color: lights[h.instrument.id]!, mark: sign[h.instrument.currency] })));
    // Mixed and spread by a fixed rule, so the same portfolio falls the same way.
    coins.forEach((c, i) => {
      const s = ((i * 7919) % 997) / 997;
      c.x = r + s * (w - 2 * r);
      c.y = -r - (((i * 5) % n) / n) * H * 1.5;
      c.angle = s * 6;
      c.vx = (s - 0.5) * 80;
    });
    let frame = 0, before = 0, quiet = 0, tips = 0, seen = false, held: Coin | null = null, last = { x: 0, y: 0, t: 0 };
    const show = () => { g.clearRect(0, 0, w, H); coins.forEach((c) => paint(g, c)); };
    const run = (dt: number) => {
      let fast = 0;
      for (let i = 0; i < 4; i++) fast = stepCoins(coins, w, H, gravity.current.x * 1900, gravity.current.y * 1900, dt / 4, held);
      return fast;
    };
    const step = (now: number) => {
      frame = 0;
      const dt = Math.min(0.024, (now - before) / 1000 || 0.016);
      before = now;
      quiet = run(dt) < 14 && !held ? quiet + 1 : 0;
      if (quiet % 8 === 7 && tips < 40 && tip(coins, w, H, gravity.current.x, gravity.current.y)) { tips++; quiet = 0; }
      show();
      if (quiet < 24) frame = requestAnimationFrame(step);
    };
    const go = () => { quiet = tips = 0; if (!frame && seen) { before = performance.now(); frame = requestAnimationFrame(step); } };
    wake.current = go;
    // The page moves under the coins, so they stay behind and roll.
    const leave = still() ? undefined : deck?.listen((_, moved) => {
      if (!seen) return;
      for (const c of coins) c.vx = Math.max(-1500, Math.min(1500, c.vx + moved * w * 5));
      go();
    });

    const at = (e: PointerEvent) => { const b = el.getBoundingClientRect(); return { x: e.clientX - b.left, y: e.clientY - b.top, t: e.timeStamp }; };
    const down = (e: PointerEvent) => {
      last = at(e);
      held = coins.find((c) => Math.hypot(c.x - last.x, c.y - last.y) < c.r * 1.15) ?? null;
      if (!held) return;
      el.setPointerCapture(e.pointerId);
      held.vx = held.vy = 0;
      go();
    };
    const move = (e: PointerEvent) => {
      if (!held) return;
      const p = at(e), dt = Math.max(8, p.t - last.t) / 1000;
      held.vx = held.vx * 0.4 + ((p.x - last.x) / dt) * 0.6;
      held.vy = held.vy * 0.4 + ((p.y - last.y) / dt) * 0.6;
      held.x = p.x; held.y = p.y;
      last = p;
      go();
    };
    const up = () => { if (held) { const v = Math.hypot(held.vx, held.vy), k = v > 1800 ? 1800 / v : 1; held.vx *= k; held.vy *= k; held = null; go(); } };
    // A finger on a coin moves the coin, a finger next to it scrolls the page.
    const grab = (e: TouchEvent) => { if (held) e.preventDefault(); };

    if (still()) { for (let i = 0; i < 1500; i++) { run(0.016); if (i % 60 === 59) tip(coins, w, H, 0, 1); } coins.forEach((c) => { c.vx = c.vy = 0; }); }
    const watch = new IntersectionObserver(([e]) => { seen = e!.isIntersecting; if (seen && !still()) go(); else { cancelAnimationFrame(frame); frame = 0; } }, { threshold: 0.45 });
    void document.fonts.load('800 40px "Archivo Variable"', "€$").catch(() => []).then(() => { show(); watch.observe(el); });
    el.addEventListener("pointerdown", down); el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up); el.addEventListener("pointercancel", up);
    el.addEventListener("touchstart", grab, { passive: false }); el.addEventListener("touchmove", grab, { passive: false });
    return () => {
      cancelAnimationFrame(frame); leave?.(); watch.disconnect(); wake.current = () => {};
      el.removeEventListener("pointerdown", down); el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up); el.removeEventListener("pointercancel", up);
      el.removeEventListener("touchstart", grab); el.removeEventListener("touchmove", grab);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, deck]);

  useEffect(() => {
    if (tilt !== "on") return;
    const f = (e: DeviceOrientationEvent) => {
      if (e.gamma === null || e.beta === null) return;
      const next = { x: Math.sin((e.gamma * Math.PI) / 180), y: Math.sin((e.beta * Math.PI) / 180) };
      if (Math.hypot(next.x - gravity.current.x, next.y - gravity.current.y) > 0.03) { gravity.current = next; wake.current(); }
    };
    addEventListener("deviceorientation", f);
    return () => { removeEventListener("deviceorientation", f); gravity.current = { x: 0, y: 1 }; };
  }, [tilt]);

  const askTilt = async () => {
    const ask = (DeviceOrientationEvent as Tilt).requestPermission;
    try { setTilt(!ask || await ask() === "granted" ? "on" : "refused"); } catch { setTilt("refused"); }
  };
  if (counts.every((n) => n === 0)) return null;
  return (
    <>
      <h2>Your money in coins</h2>
      <p className="lead">Each coin is about {cash(worth).replace(".00", "")}. Pick one up and throw it.</p>
      <canvas ref={ref} className="coins" role="img"
        aria-label={priced.map((h, i) => `${counts[i]} coins of ${h.instrument.ticker}`).join(", ")} />
      {"DeviceOrientationEvent" in window && matchMedia("(pointer: coarse)").matches && !still() &&
        <div className="actions"><button type="button" onClick={() => void (tilt === "on" ? setTilt("off") : askTilt())}>
          {tilt === "on" ? "Stop tilting" : "Tilt your phone to roll them"}</button>
          {tilt === "refused" && <p className="small">Your phone did not allow motion. Close the app and try again to be asked once more.</p>}</div>}
    </>
  );
}
