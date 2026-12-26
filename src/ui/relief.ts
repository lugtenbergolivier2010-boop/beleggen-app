/** The shape of a sign as two soft height maps: `edge` close to the outline, `hill` rounded. */
export interface Relief { edge: Sampler; hill: Sampler; /** Outside this box both are 0. */ box: [left: number, top: number, right: number, bottom: number] }
type Sampler = (x: number, y: number) => number;

const CELL = 1;

function blur(src: Float32Array, w: number, h: number, r: number): Float32Array {
  let a = src;
  for (const [step, len, lines, stride] of [[1, w, h, w], [w, h, w, 1]] as const) {
    const b = new Float32Array(a.length);
    for (let l = 0; l < lines; l++) {
      let sum = 0;
      for (let i = -r; i < len + r; i++) {
        if (i + r < len && i + r >= 0) sum += a[l * stride + (i + r) * step]!;
        if (i - r - 1 >= 0) sum -= a[l * stride + (i - r - 1) * step]!;
        if (i >= 0 && i < len) b[l * stride + i * step] = sum / (2 * r + 1);
      }
    }
    a = b;
  }
  return a;
}

export function relief(glyph: string, size: number, width: number, height: number, x: number, y: number): Relief {
  const w = Math.ceil(width / CELL), h = Math.ceil(height / CELL);
  const c = Object.assign(document.createElement("canvas"), { width: w, height: h });
  const g = c.getContext("2d", { willReadFrequently: true })!;
  g.font = `750 ${size / CELL}px "Archivo Variable", sans-serif`;
  g.textAlign = "center";
  const m = g.measureText(glyph);
  g.fillText(glyph, w * x, h * y + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2);
  const rgba = g.getImageData(0, 0, w, h).data;
  const cover = new Float32Array(w * h);
  for (let i = 0; i < cover.length; i++) cover[i] = rgba[i * 4 + 3]! / 255;
  const r = Math.max(1, Math.round(size / 42));
  const at = (f: Float32Array): Sampler => (px, py) => {
    const cx = px / CELL, cy = py / CELL, x0 = Math.floor(cx), y0 = Math.floor(cy);
    if (x0 < 0 || y0 < 0 || x0 >= w - 1 || y0 >= h - 1) return 0;
    const u = cx - x0, v = cy - y0, i = y0 * w + x0;
    return (f[i]! * (1 - u) + f[i + 1]! * u) * (1 - v) + (f[i + w]! * (1 - u) + f[i + w + 1]! * u) * v;
  };
  const mid = height * y, wide = m.width / 2 + size / 8, tall = (m.actualBoundingBoxAscent + m.actualBoundingBoxDescent) / 2 + size / 8;
  return { box: [width * x - wide, mid - tall, width * x + wide, mid + tall], edge: at(blur(cover, w, h, 1)), hill: at(blur(blur(cover, w, h, r), w, h, r)) };
}
