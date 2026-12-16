// The reel, drawn frame by frame on a canvas. render(i) returns frame i as JPEG.
// Everything it needs comes from /timeline.json; pictures come from /media/.
const T = await (await fetch("/timeline.json")).json();
const { W, H, fps } = T;
const U = Math.min(W, H); // lengths are shares of the frame's short side
const canvas = document.getElementById("c");
canvas.width = W; canvas.height = H;
const ctx = canvas.getContext("2d");
const layerA = new OffscreenCanvas(W, H), layerB = new OffscreenCanvas(W, H);
const gA = layerA.getContext("2d"), gB = layerB.getContext("2d");

const theme = T.theme;
const FX = T.effects || {};
const SERIF = T.type === "serif";
// The serif and the Sanskrit typeface come with the skill, so they look the same on every computer.
if (SERIF) await Promise.all((T.fonts || []).map(async (f) => { try { const face = new FontFace(f.family, "url(/fonts/" + f.file + ")", { weight: f.weight, style: f.style }); await face.load(); document.fonts.add(face); } catch { /* the computer's own serif is used instead */ } }));
// The Sanskrit typeface has one weight; a made-up bold would smear its joins.
const weightOf = (text, w) => (SERIF ? (/[\u0900-\u097f]/.test(text) ? 400 : 700) : w);
const FONT = (theme.font ? JSON.stringify(theme.font) + ", " : "") + (SERIF ? '"Judson", "Tiro Devanagari Sanskrit", Georgia, "Times New Roman", "Noto Serif", ' : "") + '"Inter", "SF Pro Display", "Segoe UI", "Helvetica Neue", "Noto Sans", "Kohinoor Devanagari", "Noto Sans Devanagari", "Kohinoor Telugu", "Noto Sans Telugu", "Tamil Sangam MN", "Noto Sans Tamil", "Malayalam Sangam MN", "Noto Sans Malayalam", "Nirmala UI", "Mangal", "Lohit Devanagari", "Lohit Telugu", "Lohit Tamil", "Lohit Malayalam", system-ui, sans-serif';
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const easeOut = (p) => 1 - Math.pow(1 - clamp(p), 3);
const easeInOut = (p) => { p = clamp(p); return p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2; };
const back = (p) => { p = clamp(p); const c = 1.70158; return 1 + (c + 1) * Math.pow(p - 1, 3) + c * Math.pow(p - 1, 2); };
const rgba = (hex, a) => { const n = hex.replace("#", ""); const v = n.length === 3 ? [...n].map((c) => parseInt(c + c, 16)) : [0, 2, 4].map((i) => parseInt(n.slice(i, i + 2), 16)); return "rgba(" + v.join(", ") + ", " + a + ")"; };
const lum = (hex) => { const n = hex.replace("#", ""); const v = [0, 2, 4].map((i) => parseInt(n.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4))); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
const onAccent = lum(theme.accent) > 0.45 ? "#101214" : "#ffffff";

// Pictures: stills are loaded once; a video scene's frames are fetched as needed.
const stills = new Map();
const recent = new Map();
async function bitmap(url) {
  const r = await fetch(url);
  if (!r.ok) return null;
  return createImageBitmap(await r.blob());
}
for (const s of T.scenes) if (s.media?.kind === "image") stills.set(s.id, await bitmap("/media/" + s.media.file));
// A split scene's second picture.
for (const s of T.scenes) if (s.split?.media?.kind === "image") stills.set(s.id + "/2", await bitmap("/media/" + s.split.media.file));
// The channel's own marks: a logo and a handle, in a corner of every frame and large on the end card.
const BRAND = T.brand || {};
const logo = BRAND.logo ? await bitmap("/media/" + BRAND.logo) : null;
async function picture(s, t, second) {
  const media = second ? s.split?.media : s.media;
  if (!media) return null;
  if (media.kind === "image") return stills.get(second ? s.id + "/2" : s.id);
  const n = clamp(Math.floor((t / 1000) * fps) + 1, 1, media.frames);
  const url = "/media/" + media.dir + "/" + String(n).padStart(5, "0") + ".jpg";
  if (recent.has(url)) return recent.get(url);
  const b = await bitmap(url);
  recent.set(url, b);
  if (recent.size > 10) { const k = recent.keys().next().value; recent.get(k)?.close(); recent.delete(k); }
  return b;
}

// Where a picture sits for its motion, at p (0 at the scene's start, 1 at its end).
function motionAt(kind, p) {
  const e = clamp(p, 0, 1.25);
  const far = 0.07;
  switch (kind) {
    case "zoom-in": return { z: 1.02 + 0.15 * e, x: 0, y: 0 };
    case "zoom-out": return { z: 1.19 - 0.15 * e, x: 0, y: 0 };
    case "pan-left": return { z: 1.16, x: (0.5 - e) * 2 * far, y: 0 };
    case "pan-right": return { z: 1.16, x: (e - 0.5) * 2 * far, y: 0 };
    case "pan-up": return { z: 1.16, x: 0, y: (0.5 - e) * 2 * far };
    case "pan-down": return { z: 1.16, x: 0, y: (e - 0.5) * 2 * far };
    case "drift": return { z: 1.1 + 0.02 * Math.sin(e * 3), x: 0.03 * Math.sin(e * 2.2), y: 0.02 * Math.cos(e * 1.7) };
    default: return { z: 1, x: 0, y: 0 };
  }
}

function wrap(g, text, maxW) {
  const rows = [];
  const space = g.measureText(" ").width;
  // A line break in the words is kept: a verse breaks where its writer broke it.
  for (const line of String(text).split("\n")) {
    rows.push([]);
    let width = 0;
    for (const word of line.split(/\s+/).filter(Boolean)) {
      const w = g.measureText(word).width;
      if (rows.at(-1).length && width + space + w > maxW) { rows.push([]); width = 0; }
      width += (rows.at(-1).length ? space : 0) + w;
      rows.at(-1).push({ word, w });
    }
  }
  return rows.filter((r) => r.length).map((r) => ({ words: r, width: r.reduce((n, x) => n + x.w, 0) + space * (r.length - 1), space }));
}

// Where words sit, as a share of the height: a tall frame keeps clear of the apps' own buttons.
const POS = H > W * 1.5 ? { top: 0.2, middle: 0.5, bottom: 0.73 } : H > W ? { top: 0.17, middle: 0.5, bottom: 0.8 } : { top: 0.18, middle: 0.5, bottom: 0.82 };

// A camera move: the picture's point (x, y) is brought to the middle of the frame at a
// zoom, from one place to another across the scene. The frame never leaves the picture.
function cameraAt(s, p) {
  // A camera following a face moves at the face's own steady pace; a designed move eases.
  const e = s.camera.steady ? clamp(p) : easeInOut(p), a = s.camera.from, b = s.camera.to;
  return { x: a.x + (b.x - a.x) * e, y: a.y + (b.y - a.y) * e, zoom: a.zoom * Math.pow(b.zoom / a.zoom, e) };
}
function putCamera(g, img, base, c) {
  const w = img.width * base * c.zoom, h = img.height * base * c.zoom;
  const along = (size, frame, at) => (size >= frame ? clamp(frame / 2 - at * size, frame - size, 0) : (frame - size) / 2);
  const l = along(w, W, c.x), t = along(h, H, c.y);
  g.drawImage(img, l, t, w, h);
  return { l, t, w, h, unit: U / (img.width * base) };
}

// ---- Motion graphics -------------------------------------------------------------
// Each is drawn on its scene's own clock (t, milliseconds into the scene), so it moves
// with the scene through a transition. A graphic's "at" and "end" are on that clock too.
const TALL = H > W * 1.5;
const SAFE = T.safe;
// The box of everything drawn as words or marks, gathered only while the safe-zone proof runs.
let gathered = null;
const note = (what, x0, y0, x1, y1) => { if (gathered) gathered.push({ what, x0: x0 / W, y0: y0 / H, x1: x1 / W, y1: y1 / H }); };
// Kinds of graphic left out of the picture: only the proofs leave any out.
const hidden = new Set();
const sceneOut = (s, t) => clamp((s.dur - t) / 260);
// The place under the middle of the frame that a name strap or a button takes: above the
// captions when they sit at the bottom, and never under the apps' own buttons.
const lowSlot = (s) => (T.captions.style !== "none" && T.captions.position === "bottom" && s.words.length ? (TALL ? 0.6 : 0.62) : TALL ? 0.74 : 0.82);

// Small signs, drawn on a 24 by 24 square.
const P = (d) => new Path2D(d);
const starPath = (() => { let d = ""; for (let i = 0; i < 10; i++) { const r = i % 2 ? 4.5 : 10.6, a = -Math.PI / 2 + (i * Math.PI) / 5; d += (i ? "L" : "M") + (12 + r * Math.cos(a)).toFixed(2) + " " + (12.6 + r * Math.sin(a)).toFixed(2); } return d + "Z"; })();
const GLYPHS = {
  heart: { fill: P("M12 21C12 21 3 14.5 3 8.5C3 5.5 5.4 3.5 8 3.5C9.7 3.5 11.2 4.4 12 5.8C12.8 4.4 14.3 3.5 16 3.5C18.6 3.5 21 5.5 21 8.5C21 14.5 12 21 12 21Z"), color: "#ff3b5c" },
  star: { fill: P(starPath), color: "#ffc93c" },
  check: { stroke: P("M4.5 12.5L10 18L19.5 6.5"), width: 3.2, color: "#2fd27a" },
  cross: { stroke: P("M6 6L18 18M18 6L6 18"), width: 3.2, color: "#ff4d4d" },
  plus: { stroke: P("M12 5V19M5 12H19"), width: 3.2, color: "#ffffff" },
  fire: { fill: P("M12 2C12.5 6 17.5 8.5 17.5 14C17.5 18.5 14.8 22 12 22C9.2 22 6.5 18.5 6.5 14.5C6.5 12 8 10.5 9 9C9.5 11 10.5 12 11.5 12C10.5 8.5 11 4.5 12 2Z"), color: "#ff7a1a" },
  bulb: { fill: P("M12 2.5A7 7 0 0 0 8 15.3V17.5H16V15.3A7 7 0 0 0 12 2.5ZM9 19H15V20.2A1.3 1.3 0 0 1 13.7 21.5H10.3A1.3 1.3 0 0 1 9 20.2Z"), color: "#ffd54a" },
  bolt: { fill: P("M13.5 2L4.5 13.5H11L9.5 22L19.5 9.5H13Z"), color: "#ffd60a" },
  clock: { fill: P("M12 2A10 10 0 1 0 12 22A10 10 0 1 0 12 2ZM12 4.6A7.4 7.4 0 1 1 12 19.4A7.4 7.4 0 1 1 12 4.6Z"), rule: "evenodd", stroke: P("M12 7.6V12L15.4 14"), width: 2.2, color: "#ffffff" },
  pin: { fill: P("M12 2C8 2 5 5 5 9C5 14 12 22 12 22C12 22 19 14 19 9C19 5 16 2 12 2ZM12 6.3A2.7 2.7 0 1 0 12 11.7A2.7 2.7 0 1 0 12 6.3Z"), rule: "evenodd", color: "#ff4d4d" },
  bell: { fill: P("M12 2.5C8.5 2.5 6.5 5.2 6.5 9V13.5L4.5 17H19.5L17.5 13.5V9C17.5 5.2 15.5 2.5 12 2.5ZM9.8 18.5A2.3 2.3 0 0 0 14.2 18.5Z"), color: "#ffc93c" },
  thumb: { fill: P("M2.5 10.5H6.5V21H2.5ZM8 10.5L12 2.5C13.7 2.5 14.8 3.9 14.4 5.6L13.6 9H19.3C20.8 9 21.8 10.4 21.4 11.8L19.4 19.4C19.1 20.4 18.2 21 17.2 21H8Z"), color: "#4da3ff" },
  sparkle: { fill: P("M12 2C12.6 7.5 16.5 11.4 22 12C16.5 12.6 12.6 16.5 12 22C11.4 16.5 7.5 12.6 2 12C7.5 11.4 11.4 7.5 12 2Z"), color: "#fff1a8" },
  up: { fill: P("M12 3L20 12H15V21H9V12H4Z"), color: "#2fd27a" },
  down: { fill: P("M12 21L4 12H9V3H15V12H20Z"), color: "#ff4d4d" },
  share: { fill: P("M13 4L21 11L13 18V13.5C8 13.5 5 15 3 19C3.5 12.5 7 9 13 8.5Z"), color: "#ffffff" },
  bookmark: { fill: P("M6 3H18V21L12 16.5L6 21Z"), color: "#ffffff" },
  comment: { fill: P("M4 4H20A1.5 1.5 0 0 1 21.5 5.5V15.5A1.5 1.5 0 0 1 20 17H11L6 21.5V17H4A1.5 1.5 0 0 1 2.5 15.5V5.5A1.5 1.5 0 0 1 4 4Z"), color: "#ffffff" },
  question: { char: "?" }, exclaim: { char: "!" },
};
function glyph(g, name, x, y, r, color) {
  const d = GLYPHS[name], ink = color || d.color || theme.accent;
  g.save(); g.translate(x, y); g.scale(r / 12, r / 12); g.translate(-12, -12);
  if (d.char) {
    g.fillStyle = ink; g.beginPath(); g.arc(12, 12, 10.6, 0, Math.PI * 2); g.fill();
    g.shadowColor = "transparent"; g.fillStyle = lum(ink) > 0.45 ? "#101214" : "#ffffff";
    g.font = "800 15px " + FONT; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(d.char, 12, 12.9);
  }
  if (d.fill) { g.fillStyle = ink; g.fill(d.fill, d.rule || "nonzero"); }
  if (d.stroke) { g.strokeStyle = d.fill ? ink : ink; g.lineWidth = d.width || 2.4; g.lineCap = "round"; g.lineJoin = "round"; g.stroke(d.stroke); }
  g.restore();
}
// A label on a dark plate. Returns the box it took. cx, cy: its middle.
function pill(g, text, cx, cy, size, alpha, what) {
  g.save();
  g.font = "700 " + Math.round(size) + "px " + FONT;
  const w = g.measureText(text).width + size * 1.1, h = size * 1.75;
  // Kept inside the frame, and on a tall frame clear of the apps' own buttons.
  const x0 = W * (SAFE && TALL ? SAFE.left + 0.01 : 0.03), x1 = W * (SAFE && TALL ? (cy > H * SAFE.rightFrom ? 1 - SAFE.right - 0.01 : 0.95) : 0.97);
  const y0 = H * (SAFE && TALL ? SAFE.top + 0.01 : 0.03), y1 = H * (SAFE && TALL ? 1 - SAFE.bottom - 0.01 : 0.97);
  const x = clamp(cx - w / 2, x0, Math.max(x0, x1 - w)), y = clamp(cy - h / 2, y0, Math.max(y0, y1 - h));
  g.globalAlpha *= clamp(alpha);
  g.shadowColor = "rgba(0, 0, 0, 0.4)"; g.shadowBlur = size * 0.5; g.shadowOffsetY = size * 0.08;
  g.fillStyle = "rgba(12, 14, 18, 0.84)"; g.beginPath(); g.roundRect(x, y, w, h, h / 2); g.fill();
  g.shadowColor = "transparent"; g.fillStyle = "#ffffff"; g.textAlign = "center"; g.textBaseline = "middle";
  g.fillText(text, x + w / 2, y + h / 2 + size * 0.04);
  g.restore();
  if (alpha > 0.5) note(what, x, y, x + w, y + h);
  return { x, y, w, h };
}

// Callouts: a circle, a box or an arrow drawn onto the picture, as if by hand, at a point
// of the picture. rect: where the picture sits in the frame, so the mark moves with it.
function drawCallouts(g, s, t, rect) {
  for (const o of s.callouts) {
    if (t < o.at || t >= o.end) continue;
    const dt = t - o.at, p = easeInOut(dt / 560), out = clamp((o.end - t) / 240) * sceneOut(s, t);
    const x = rect.l + o.x * rect.w, y = rect.t + o.y * rect.h, lw = Math.max(4, U * 0.011), text = U * 0.038;
    // A size is a share of the picture's width, so the mark grows and shrinks with the
    // picture; left out, it is about a quarter of the frame's short side at the picture's own fit.
    const span = (o.size ?? (o.shape === "arrow" ? 0.2 : 0.24) * (rect.unit || U / rect.w)) * rect.w;
    g.save();
    g.globalAlpha = out; g.strokeStyle = theme.accent; g.lineWidth = lw; g.lineCap = "round"; g.lineJoin = "round";
    g.shadowColor = "rgba(0, 0, 0, 0.6)"; g.shadowBlur = U * 0.012; g.shadowOffsetY = U * 0.003;
    let label = null;
    if (o.shape === "circle") {
      const r = (span / 2) * (1 + 0.012 * Math.sin(dt / 380));
      g.save(); g.translate(x, y); g.rotate(-0.14);
      g.beginPath(); g.ellipse(0, 0, r, r * 0.93, 0, -1.9, -1.9 + (Math.PI * 2 + 0.35) * p); g.stroke();
      g.restore();
      const under = y + r + text * 1.5;
      label = [x, under < H * (TALL ? 0.8 : 0.93) ? under : y - r - text * 1.5];
    } else if (o.shape === "box") {
      const w = o.w ? o.w * rect.w : span, h = o.h ? o.h * rect.h : w * 0.6, around = 2 * (w + h);
      g.setLineDash([around * p, around]);
      g.beginPath(); g.roundRect(x - w / 2, y - h / 2, w, h, U * 0.014); g.stroke();
      g.setLineDash([]);
      const over = y - h / 2 - text * 1.5;
      label = [x, over > H * (TALL ? 0.09 : 0.04) ? over : y + h / 2 + text * 1.5];
    } else {
      // An arrow: a curved line from its tail to just short of the point, then its head.
      const from = o.from || (x < W / 2 ? "right" : "left");
      const [dx, dy] = { left: [-1, -0.35], right: [1, -0.35], top: [-0.3, -1], bottom: [-0.3, 1] }[from];
      const L = span, n = Math.hypot(dx, dy), ux = dx / n, uy = dy / n;
      const tail = [x + ux * L, y + uy * L], tip = [x + ux * U * 0.02, y + uy * U * 0.02];
      const bend = [(tail[0] + tip[0]) / 2 - uy * L * 0.22, (tail[1] + tip[1]) / 2 + ux * L * 0.22];
      const at = (q) => [(1 - q) * (1 - q) * tail[0] + 2 * (1 - q) * q * bend[0] + q * q * tip[0], (1 - q) * (1 - q) * tail[1] + 2 * (1 - q) * q * bend[1] + q * q * tip[1]];
      g.beginPath(); g.moveTo(tail[0], tail[1]);
      for (let k = 1; k <= 28; k++) { const q = (k / 28) * p; g.lineTo(...at(q)); }
      g.stroke();
      const hp = clamp((dt - 430) / 220);
      if (hp > 0) {
        const before = at(0.86), dir = Math.atan2(tip[1] - before[1], tip[0] - before[0]), len = Math.max(U * 0.035, L * 0.2) * easeOut(hp);
        g.beginPath();
        g.moveTo(tip[0] - len * Math.cos(dir - 0.5), tip[1] - len * Math.sin(dir - 0.5)); g.lineTo(tip[0], tip[1]); g.lineTo(tip[0] - len * Math.cos(dir + 0.5), tip[1] - len * Math.sin(dir + 0.5));
        g.stroke();
      }
      label = [tail[0] + ux * text * 1.2, tail[1] + uy * text * 1.6];
    }
    if (o.label) pill(g, o.label, label[0], label[1], text, (dt - 380) / 300, "a callout's label");
    g.restore();
  }
}

// A name strap: a title and a line under it on a dark plate, wiped in from the left
// behind a bar in the accent colour.
function drawLowerThird(g, s, t) {
  const o = s.lowerThird;
  if (t < o.at || t >= o.end) return;
  const show = easeOut((t - o.at) / 520) * easeInOut(Math.min((o.end - t) / 320, sceneOut(s, t)));
  if (show <= 0.001) return;
  g.save();
  let big = Math.round(U * 0.056);
  const small = Math.round(U * 0.036), padX = U * 0.034, padY = U * 0.024, bar = Math.max(5, U * 0.012), room = W * 0.8 - padX * 2 - bar;
  const titleFont = () => weightOf(o.title, 800) + " " + big + "px " + FONT;
  g.font = titleFont();
  while (g.measureText(o.title).width > room && big > U * 0.034) { big -= 2; g.font = titleFont(); }
  const tw = g.measureText(o.title).width;
  g.font = weightOf(o.subtitle, 600) + " " + small + "px " + FONT;
  const sw = o.subtitle ? Math.min(room, g.measureText(o.subtitle).width) : 0;
  const w = bar + padX * 2 + Math.max(tw, sw), h = padY * 2 + big * 1.12 + (o.subtitle ? small * 1.5 : 0);
  const x = W * 0.07, y = H * lowSlot(s) - h / 2;
  g.shadowColor = "rgba(0, 0, 0, 0.4)"; g.shadowBlur = U * 0.03; g.shadowOffsetY = U * 0.006;
  g.fillStyle = theme.accent; g.fillRect(x, y + (h / 2) * (1 - Math.min(1, show * 1.6)), bar, h * Math.min(1, show * 1.6));
  g.shadowColor = "transparent";
  g.beginPath(); g.rect(x + bar, y - 2, (w - bar) * show, h + 4); g.clip();
  g.fillStyle = "rgba(12, 14, 18, 0.82)"; g.beginPath(); g.roundRect(x + bar, y, w - bar, h, [0, U * 0.016, U * 0.016, 0]); g.fill();
  const slide = (1 - show) * -U * 0.05;
  g.textAlign = "left"; g.textBaseline = "middle";
  g.font = titleFont(); g.fillStyle = "#ffffff"; g.fillText(o.title, x + bar + padX + slide, y + padY + big * 0.58);
  if (o.subtitle) { g.font = weightOf(o.subtitle, 600) + " " + small + "px " + FONT; g.fillStyle = "rgba(255, 255, 255, 0.82)"; g.fillText(o.subtitle, x + bar + padX + slide, y + padY + big * 1.12 + small * 0.8, room); }
  g.restore();
  if (show > 0.5) note("the lower third", x, y, x + w, y + h);
}

// A step's number in a disc of the accent colour, landing with a bounce, a ring sweeping round it.
function drawStep(g, step, x, y, r, t, out) {
  const q = clamp((t - 120) / 460);
  if (q <= 0) return;
  g.save();
  g.globalAlpha = clamp(q * 3) * out; g.translate(x, y); g.scale(back(q), back(q));
  g.shadowColor = "rgba(0, 0, 0, 0.45)"; g.shadowBlur = r * 0.5; g.shadowOffsetY = r * 0.08;
  g.fillStyle = theme.accent; g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.fill();
  g.shadowColor = "transparent";
  const sweep = easeInOut((t - 380) / 700);
  if (sweep > 0) { g.strokeStyle = "rgba(255, 255, 255, 0.92)"; g.lineWidth = r * 0.09; g.lineCap = "round"; g.beginPath(); g.arc(0, 0, r * 1.2, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * sweep); g.stroke(); }
  g.fillStyle = onAccent; g.font = "800 " + Math.round(r * 1.15) + "px " + FONT; g.textAlign = "center"; g.textBaseline = "middle";
  g.fillText(String(step.n), 0, r * 0.07);
  g.restore();
  note("a step's number", x - r * 1.25, y - r * 1.25, x + r * 1.25, y + r * 1.25);
}
// How far along the steps are: one short bar for each step, filled up to this one.
function drawPips(g, step, y, t, out) {
  const gap = U * 0.012, seg = Math.min(U * 0.055, (W * 0.7 - gap * (step.of - 1)) / step.of), h = Math.max(4, U * 0.009), total = seg * step.of + gap * (step.of - 1);
  g.save(); g.shadowColor = "transparent";
  for (let k = 0; k < step.of; k++) {
    const a = easeOut((t - 420 - k * 60) / 320) * out;
    if (a <= 0.01) continue;
    g.globalAlpha = a; g.fillStyle = k < step.n ? theme.accent : "rgba(255, 255, 255, 0.4)";
    g.beginPath(); g.roundRect(W / 2 - total / 2 + k * (seg + gap), y, seg, h, h / 2); g.fill();
  }
  g.restore();
}

// A number that counts up to its value, with what it measures under it, and a bar that
// fills when the number is a share of something. Digits keep one width, so it does not shake.
function drawStat(g, s, t) {
  const st = s.stat, out = sceneOut(s, t), span = Math.min(1700, Math.max(700, s.dur * 0.45)), e = easeOut((t - 300) / span);
  const fmt = (v) => { const [a, b] = Math.abs(v).toFixed(st.decimals).split("."); return (v < 0 ? "-" : "") + st.prefix + (Math.abs(v) >= 10000 ? a.replace(/\B(?=(\d{3})+(?!\d))/g, ",") : a) + (b ? "." + b : "") + st.suffix; };
  const shown = fmt(e >= 1 ? st.value : st.from + (st.value - st.from) * e), last = fmt(st.value);
  const maxW = W * (TALL ? 0.76 : 0.8);
  let size = Math.round(U * 0.27);
  const cells = (str) => { const dw = Math.max(...[..."0123456789"].map((d) => g.measureText(d).width)); return [...str].map((ch) => ({ ch, w: /\d/.test(ch) ? dw : g.measureText(ch).width })); };
  const widthOf = (str) => cells(str).reduce((n, c) => n + c.w, 0);
  g.save();
  g.font = "800 " + size + "px " + FONT;
  while (widthOf(last) > maxW && size > U * 0.09) { size -= 6; g.font = "800 " + size + "px " + FONT; }
  const numberFont = g.font, lab = Math.round(U * 0.05);
  g.font = weightOf(st.label, 600) + " " + lab + "px " + FONT;
  const rows = st.label ? wrap(g, st.label, maxW).slice(0, 3) : [], labH = lab * 1.3, barH = Math.max(8, U * 0.022);
  const total = size + (rows.length ? U * 0.03 + rows.length * labH : 0) + (st.of ? U * 0.05 + barH : 0), top = H * 0.5 - total / 2;
  g.textBaseline = "middle"; g.textAlign = "left";
  g.shadowColor = "rgba(0, 0, 0, 0.5)"; g.shadowBlur = U * 0.03; g.shadowOffsetY = U * 0.005;
  // The number.
  const q = clamp((t - 150) / 420), ny = top + size / 2;
  g.save(); g.globalAlpha = clamp(q * 3) * out; g.translate(W / 2, ny); g.scale(q <= 0 ? 0.7 : 0.7 + 0.3 * back(q), q <= 0 ? 0.7 : 0.7 + 0.3 * back(q));
  g.font = numberFont; g.fillStyle = theme.accent;
  let x = -widthOf(shown) / 2;
  for (const c of cells(shown)) { g.fillText(c.ch, x + (c.w - g.measureText(c.ch).width) / 2, 0); x += c.w; }
  g.restore();
  let wide = widthOf(last), bottom = top + size;
  // What it measures.
  g.font = weightOf(st.label, 600) + " " + lab + "px " + FONT;
  rows.forEach((row, r) => {
    const a = easeOut((t - 520 - r * 110) / 480), y = top + size + U * 0.03 + r * labH + labH / 2;
    g.globalAlpha = a * out; g.fillStyle = theme.text;
    let lx = (W - row.width) / 2;
    for (const w of row.words) { g.fillText(w.word, lx, y + (1 - a) * lab * 0.5); lx += w.w + row.space; }
    wide = Math.max(wide, row.width); bottom = y + labH / 2;
  });
  // The bar.
  if (st.of) {
    const bw = Math.min(maxW, W * 0.6), by = bottom + U * 0.05, a = easeOut((t - 350) / 400) * out, part = clamp((e >= 1 ? st.value : st.from + (st.value - st.from) * e) / st.of);
    g.shadowColor = "transparent"; g.globalAlpha = a;
    g.fillStyle = "rgba(255, 255, 255, 0.24)"; g.beginPath(); g.roundRect(W / 2 - bw / 2, by, bw, barH, barH / 2); g.fill();
    if (part > 0.005) { g.fillStyle = theme.accent; g.beginPath(); g.roundRect(W / 2 - bw / 2, by, Math.max(barH, bw * part), barH, barH / 2); g.fill(); }
    wide = Math.max(wide, bw); bottom = by + barH;
  }
  g.restore();
  note("the counting number", W / 2 - wide / 2, top, W / 2 + wide / 2, bottom);
}

// ---- Cards for explainers: a chart, a diagram, a code card ----
// Each fills the middle of the frame, builds up piece by piece, and notes its box.
const MONO = '"JetBrains Mono", "SF Mono", Menlo, Consolas, "DejaVu Sans Mono", "Noto Sans Mono", monospace';
const fmtNum = (v, c) => { const [a, b] = Math.abs(v).toFixed(c.decimals).split("."); return (v < 0 ? "-" : "") + c.prefix + (Math.abs(v) >= 10000 ? a.replace(/\B(?=(\d{3})+(?!\d))/g, ",") : a) + (b ? "." + b : "") + c.suffix; };
// The band a card may fill: under the scene's words at the top and over the captions.
function cardZone(s) {
  const cap = T.captions.style !== "none" && (s.say || s.voice || s.speech) ? T.captions.position : null;
  let top = H * (s.text && s.textPosition !== "bottom" ? (TALL ? 0.27 : 0.3) : TALL ? 0.12 : 0.1), bottom = H * (TALL ? 0.8 : 0.9);
  if (cap === "bottom") bottom = H * (TALL ? 0.64 : 0.72);
  if (cap === "top") top = Math.max(top, H * (TALL ? 0.3 : 0.3));
  if (s.text && s.textPosition === "bottom") bottom = Math.min(bottom, H * (TALL ? 0.62 : 0.66));
  return { top, bottom, h: bottom - top };
}
function cardTitle(g, text, y, out) {
  if (!text) return y;
  const size = Math.round(U * 0.05);
  g.font = weightOf(text, 700) + " " + size + "px " + FONT; g.textAlign = "center"; g.textBaseline = "middle";
  const rows = wrap(g, text, W * 0.8).slice(0, 2);
  rows.forEach((row, r) => { g.globalAlpha = out; g.fillStyle = theme.text; g.fillText(row.words.map((w) => w.word).join(" "), W / 2, y + r * size * 1.25 + size / 2); });
  return y + rows.length * size * 1.25 + U * 0.04;
}
function drawChart(g, s, t) {
  const c = s.chart, out = sceneOut(s, t), n = c.values.length;
  // In a tall frame a card stays inside the strip the apps leave clear on the right.
  const z = cardZone(s), title = c.title ? U * 0.12 : 0;
  const boxW = Math.min(W * (TALL ? 0.76 : 0.84), U * 1.1), boxH = Math.min(z.h - title, U * 0.85);
  const left = (W - boxW) / 2, top = z.top + (z.h - boxH - title) / 2;
  g.save(); g.shadowColor = "rgba(0, 0, 0, 0.45)"; g.shadowBlur = U * 0.02;
  const y0 = cardTitle(g, c.title, top, out);
  const lab = Math.round(U * (n > 8 ? 0.028 : 0.036)), val = Math.round(U * (n > 6 ? 0.034 : 0.044));
  const plotTop = y0 + val * 1.6, plotBottom = top + title + boxH - lab * 1.8, plotH = plotBottom - plotTop;
  const max = Math.max(...c.values.map((v) => v.value)) || 1;
  // The axis line draws first.
  const axis = easeOut((t - 150) / 400);
  g.globalAlpha = out * 0.6; g.strokeStyle = theme.text; g.lineWidth = Math.max(2, U * 0.004);
  g.beginPath(); g.moveTo(left, plotBottom); g.lineTo(left + boxW * axis, plotBottom); g.stroke();
  const slot = boxW / n, lit = (v) => c.highlight === null || c.highlight === v.label;
  const points = [];
  c.values.forEach((v, k) => {
    const grow = easeOut((t - 350 - k * 140) / 650), cx = left + slot * (k + 0.5), h = plotH * (v.value / max) * grow;
    points.push({ x: cx, y: plotBottom - plotH * (v.value / max), grow });
    if (c.type === "bar") {
      const bw = slot * 0.62;
      g.globalAlpha = out * (lit(v) ? 1 : 0.45); g.fillStyle = lit(v) ? theme.accent : theme.text;
      if (h > 1) { g.beginPath(); g.roundRect(cx - bw / 2, plotBottom - h, bw, h, [Math.min(bw * 0.18, h), Math.min(bw * 0.18, h), 0, 0]); g.fill(); }
      g.globalAlpha = out * clamp(grow * 2 - 1); g.fillStyle = theme.text; g.font = "700 " + val + "px " + FONT; g.textAlign = "center"; g.textBaseline = "bottom";
      g.fillText(fmtNum(v.value * grow, c), cx, plotBottom - h - val * 0.25);
    }
    g.globalAlpha = out * easeOut((t - 250 - k * 80) / 400); g.fillStyle = theme.text; g.font = "500 " + lab + "px " + FONT; g.textAlign = "center"; g.textBaseline = "top";
    g.fillText(v.label, cx, plotBottom + lab * 0.5);
  });
  if (c.type === "line") {
    // The line draws from left to right; each point lands as the line reaches it.
    const reach = clamp((t - 400) / Math.max(900, s.dur * 0.45)) * (n - 1);
    g.globalAlpha = out; g.strokeStyle = theme.accent; g.lineWidth = Math.max(4, U * 0.009); g.lineJoin = "round"; g.lineCap = "round";
    g.beginPath(); g.moveTo(points[0].x, points[0].y);
    for (let k = 1; k < n && k - 1 < reach; k++) { const f = Math.min(1, reach - (k - 1)), a = points[k - 1], b = points[k]; g.lineTo(a.x + (b.x - a.x) * f, a.y + (b.y - a.y) * f); }
    g.stroke();
    // A soft fill under the line.
    points.forEach((p, k) => {
      if (k > reach + 0.001) return;
      const v = c.values[k], r = Math.max(6, U * 0.012) * (lit(v) && c.highlight !== null ? 1.5 : 1);
      g.fillStyle = lit(v) ? theme.accent : theme.text; g.beginPath(); g.arc(p.x, p.y, r, 0, Math.PI * 2); g.fill();
      if (k === Math.floor(reach) || (c.highlight !== null && v.label === c.highlight) || k === n - 1) {
        g.fillStyle = theme.text; g.font = "700 " + val + "px " + FONT; g.textAlign = "center"; g.textBaseline = "bottom";
        g.fillText(fmtNum(v.value, c), p.x, p.y - r - val * 0.3);
      }
    });
  }
  g.restore();
  note("the chart", left, top, left + boxW, plotBottom + lab * 1.8);
}
function drawDiagram(g, s, t) {
  const d = s.diagram, out = sceneOut(s, t), n = d.steps.length;
  const row = d.layout ? d.layout === "row" : W > H * 1.15;
  g.save();
  const z = cardZone(s), titleH = d.title ? U * 0.12 : 0;
  // The largest type at which every box, and the title, fit the band.
  let size, gap, pad, boxW, fits, boxH, all;
  for (let k = 1; ; k -= 0.06) {
    size = Math.round(U * (row && n > 3 ? 0.034 : 0.044) * k);
    g.font = "700 " + size + "px " + FONT;
    gap = U * (row ? 0.07 : 0.06) * k; pad = size * 0.8;
    boxW = row ? Math.min((W * (TALL ? 0.76 : 0.9) - gap * (n - 1)) / n, U * 0.42) : Math.min(W * 0.7, U * 0.8);
    fits = d.steps.map((x) => wrap(g, x, boxW - pad * 2).slice(0, 3));
    boxH = Math.max(...fits.map((r) => r.length)) * size * 1.25 + pad * 1.6;
    all = row ? n * boxW + (n - 1) * gap : n * boxH + (n - 1) * gap;
    if ((row ? boxH : all) + titleH + (d.loop ? U * 0.1 : 0) <= z.h || k < 0.5) break;
  }
  let top = z.top + (z.h - (row ? boxH : all) - titleH - (d.loop && row ? U * 0.09 : 0)) / 2;
  if (d.title) top = cardTitle(g, d.title, top, out);
  g.font = "700 " + size + "px " + FONT;
  const at = (k) => (row ? { x: (W - all) / 2 + k * (boxW + gap), y: top } : { x: (W - boxW) / 2, y: top + k * (boxH + gap) });
  const per = Math.min(650, Math.max(380, (s.dur - 900) / n));
  d.steps.forEach((step, k) => {
    const p = at(k), a = easeOut((t - 250 - k * per) / 420), pop = a <= 0 ? 0 : 0.85 + 0.15 * back(clamp((t - 250 - k * per) / 420));
    if (a <= 0) return;
    // The arrow from the box before draws in as this box arrives.
    if (k > 0) {
      const q = at(k - 1), f = clamp((t - 250 - k * per + 200) / 300);
      const [x0, y0, x1, y1] = row ? [q.x + boxW + gap * 0.18, q.y + boxH / 2, p.x - gap * 0.18, p.y + boxH / 2] : [q.x + boxW / 2, q.y + boxH + gap * 0.18, p.x + boxW / 2, p.y - gap * 0.18];
      arrowLine(g, x0, y0, x0 + (x1 - x0) * f, y0 + (y1 - y0) * f, out, f >= 1);
    }
    g.save(); g.globalAlpha = a * out; g.translate(p.x + boxW / 2, p.y + boxH / 2); g.scale(pop, pop);
    const last = k === n - 1;
    g.fillStyle = last ? theme.accent : rgba(theme.text, 0.12); g.strokeStyle = last ? theme.accent : rgba(theme.text, 0.55); g.lineWidth = Math.max(2, U * 0.004);
    g.beginPath(); g.roundRect(-boxW / 2, -boxH / 2, boxW, boxH, U * 0.025); g.fill(); g.stroke();
    g.fillStyle = last ? onAccent : theme.text; g.textAlign = "center"; g.textBaseline = "middle"; g.font = "700 " + size + "px " + FONT;
    fits[k].forEach((r, i) => g.fillText(r.words.map((w) => w.word).join(" "), 0, (i - (fits[k].length - 1) / 2) * size * 1.25));
    g.restore();
  });
  // A loop: the last box leads back to the first, drawn once every box is in.
  if (d.loop && n > 2) {
    const f = clamp((t - 250 - n * per) / 500), a = at(0), b = at(n - 1);
    if (f > 0) {
      g.save(); g.globalAlpha = out; g.strokeStyle = theme.accent; g.lineWidth = Math.max(3, U * 0.006); g.setLineDash([U * 0.015, U * 0.012]);
      const bend = row ? U * 0.09 : U * 0.12;
      g.beginPath();
      if (row) { g.moveTo(b.x + boxW / 2, b.y + boxH + U * 0.01); g.bezierCurveTo(b.x + boxW / 2, b.y + boxH + bend, a.x + boxW / 2, a.y + boxH + bend, a.x + boxW / 2, a.y + boxH + U * 0.01); }
      else { g.moveTo(b.x + boxW + U * 0.01, b.y + boxH / 2); g.bezierCurveTo(b.x + boxW + bend, b.y + boxH / 2, a.x + boxW + bend, a.y + boxH / 2, a.x + boxW + U * 0.01, a.y + boxH / 2); }
      g.globalAlpha = out * f; g.stroke(); g.restore();
    }
  }
  g.restore();
  const first = at(0), lastP = at(n - 1);
  note("the diagram", Math.min(first.x, lastP.x), first.y, Math.max(first.x, lastP.x) + boxW, lastP.y + boxH + (d.loop && row ? U * 0.09 : 0));
}
function arrowLine(g, x0, y0, x1, y1, out, head) {
  g.save(); g.globalAlpha = out; g.strokeStyle = theme.text; g.fillStyle = theme.text; g.lineWidth = Math.max(3, U * 0.006); g.lineCap = "round";
  g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
  if (head) {
    const ang = Math.atan2(y1 - y0, x1 - x0), r = U * 0.022;
    g.beginPath(); g.moveTo(x1, y1); g.lineTo(x1 - r * Math.cos(ang - 0.5), y1 - r * Math.sin(ang - 0.5)); g.lineTo(x1 - r * Math.cos(ang + 0.5), y1 - r * Math.sin(ang + 0.5)); g.closePath(); g.fill();
  }
  g.restore();
}
// Code colours: keywords in the accent, strings green, numbers orange, comments grey.
const KEYWORDS = new Set("if else elif for while do return function def class const let var import from export new await async try catch except finally with as in of not and or is None null undefined true false True False this self print fn pub struct impl match use mut select where insert update delete into values create table".split(" "));
function tokens(line) {
  const out = [], re = /(\/\/.*$|#.*$|--.*$)|("(?:[^"\\]|\\.)*"?|'(?:[^'\\]|\\.)*'?|`(?:[^`\\]|\\.)*`?)|(\b\d[\d_.]*\b)|([A-Za-z_][\w]*)|(\s+)|(.)/g;
  let m;
  while ((m = re.exec(line))) out.push({ text: m[0], kind: m[1] ? "comment" : m[2] ? "string" : m[3] ? "number" : m[4] ? (KEYWORDS.has(m[4]) ? "keyword" : "name") : "plain" });
  return out;
}
function drawCode(g, s, t) {
  const c = s.code, out = sceneOut(s, t), n = c.lines.length, longest = Math.max(8, ...c.lines.map((l) => l.length));
  const cardW = Math.min(W * (TALL ? 0.76 : 0.9), U * 1.2), pad = U * 0.04;
  const z = cardZone(s), head = U * 0.07;
  const size = Math.round(Math.min(U * 0.045, (cardW - pad * 2 - U * 0.06) / ((longest + 2) * 0.6), (z.h - head - pad * 2) / (n * 1.5)));
  const lineH = size * 1.5, cardH = head + pad + n * lineH + pad;
  const x0 = (W - cardW) / 2, y0 = z.top + (z.h - cardH) / 2;
  const a = easeOut((t - 120) / 380);
  g.save(); g.globalAlpha = a * out;
  g.shadowColor = "rgba(0, 0, 0, 0.55)"; g.shadowBlur = U * 0.04; g.shadowOffsetY = U * 0.01;
  g.fillStyle = "#14161c"; g.beginPath(); g.roundRect(x0, y0 + (1 - a) * U * 0.04, cardW, cardH, U * 0.025); g.fill();
  g.shadowColor = "transparent";
  // The window's three dots and the language.
  ["#ff5f57", "#febc2e", "#28c840"].forEach((col, k) => { g.fillStyle = col; g.beginPath(); g.arc(x0 + pad + k * U * 0.03, y0 + head / 2, U * 0.009, 0, Math.PI * 2); g.fill(); });
  if (c.language) { g.fillStyle = "rgba(255, 255, 255, 0.5)"; g.font = "600 " + Math.round(U * 0.028) + "px " + FONT; g.textAlign = "right"; g.textBaseline = "middle"; g.fillText(c.language, x0 + cardW - pad, y0 + head / 2); }
  const per = Math.min(260, Math.max(90, (s.dur * 0.45) / n)), done = 300 + n * per;
  const colour = { keyword: theme.accent, string: "#a5d6a7", number: "#ffb86c", comment: "#7c8594", name: "#e8eaf0", plain: "#c9ced8" };
  c.lines.forEach((line, k) => {
    const ly = y0 + head + pad + k * lineH, appear = clamp((t - 300 - k * per) / 220);
    if (appear <= 0) return;
    // A highlighted line gets a band once every line is in.
    if (c.highlight.includes(k + 1)) {
      const hb = easeOut((t - done) / 380);
      if (hb > 0) { g.globalAlpha = out * hb; g.fillStyle = rgba(theme.accent, 0.3); g.fillRect(x0, ly, cardW, lineH); g.fillStyle = theme.accent; g.fillRect(x0, ly, Math.max(4, U * 0.007), lineH); }
    }
    g.globalAlpha = out * appear; g.font = "500 " + size + "px " + MONO; g.textAlign = "left"; g.textBaseline = "middle";
    g.fillStyle = "rgba(255, 255, 255, 0.28)"; g.textAlign = "right"; g.fillText(String(k + 1), x0 + pad + size * 1.2, ly + lineH / 2); g.textAlign = "left";
    let x = x0 + pad + size * 2;
    for (const tok of tokens(line)) { g.fillStyle = colour[tok.kind]; g.fillText(tok.text, x, ly + lineH / 2); x += g.measureText(tok.text).width; }
  });
  g.restore();
  note("the code card", x0, y0, x0 + cardW, y0 + cardH);
}

// A quote: a large opening mark in the accent colour, the words arriving line by line,
// and who said it under a short rule.
function drawQuote(g, s, t) {
  const q = s.quote, out = sceneOut(s, t), maxW = W * 0.76;
  let size = Math.round(U * 0.064);
  const font = () => (SERIF && !/[\u0900-\u0d7f]/.test(q.text) ? "italic 400 " : weightOf(q.text, 600) + " ") + size + "px " + FONT;
  g.save();
  g.font = font();
  let rows = wrap(g, q.text, maxW);
  while (rows.length > 6 && size > U * 0.04) { size -= 3; g.font = font(); rows = wrap(g, q.text, maxW); }
  const lineH = size * 1.34, mark = U * 0.05, by = Math.round(U * 0.04);
  const markH = mark * 3.6, total = markH + U * 0.035 + rows.length * lineH + (q.by ? U * 0.06 + by * 1.4 : 0), top = H * 0.5 - total / 2;
  g.shadowColor = "rgba(0, 0, 0, 0.5)"; g.shadowBlur = U * 0.028; g.shadowOffsetY = U * 0.005;
  // The mark: two drops with tails, drawn so it is the same on every computer.
  const m = easeOut((t - 120) / 500);
  g.save(); g.globalAlpha = m * out; g.fillStyle = theme.accent;
  for (const side of [-1.25, 1.25]) {
    g.save(); g.translate(W / 2 + side * mark, top + mark * 2.6 - (1 - m) * mark); g.scale(mark, mark);
    g.fill(P("M-1 0C-1 -1.6 -0.1 -2.4 0.9 -2.6L0.9 -2.1C0.3 -1.9 0 -1.5 0 -1A1 1 0 1 1 -1 0Z"));
    g.restore();
  }
  g.restore();
  g.textBaseline = "middle"; g.textAlign = "left"; g.font = font();
  let wide = mark * 4.6, bottom = top + markH;
  rows.forEach((row, r) => {
    const a = easeOut((t - 300 - r * 130) / 520), y = top + markH + U * 0.035 + r * lineH + lineH / 2;
    g.globalAlpha = a * out; g.fillStyle = theme.text;
    let x = (W - row.width) / 2;
    for (const w of row.words) { g.fillText(w.word, x, y + (1 - a) * size * 0.5); x += w.w + row.space; }
    wide = Math.max(wide, row.width); bottom = y + lineH / 2;
  });
  if (q.by) {
    const a = easeOut((t - 420 - rows.length * 130) / 500), y = bottom + U * 0.06;
    g.globalAlpha = a * out; g.shadowColor = "transparent"; g.fillStyle = theme.accent;
    const rw = U * 0.07 * a; g.beginPath(); g.roundRect(W / 2 - rw / 2, y - by * 0.9, rw, Math.max(4, U * 0.007), U * 0.004); g.fill();
    g.font = "700 " + by + "px " + FONT; g.textAlign = "center"; g.fillText(q.by, W / 2, y + by * 0.35, maxW);
    wide = Math.max(wide, Math.min(maxW, g.measureText(q.by).width)); bottom = y + by * 1.05;
  }
  g.restore();
  note("the quote", W / 2 - wide / 2, top, W / 2 + wide / 2, bottom);
}

// A call to action: a button that lands with a bounce, is tapped, and answers the tap.
const CTA_LOOK = {
  follow: { bg: () => theme.accent, fg: () => onAccent, icon: "plus", done: "check" },
  subscribe: { bg: () => "#ff0033", fg: () => "#ffffff", icon: "bell" },
  like: { bg: () => "#ffffff", fg: () => "#101214", icon: "heart", lit: "#ff2d55" },
  share: { bg: () => "#ffffff", fg: () => "#101214", icon: "share" },
  save: { bg: () => "#ffffff", fg: () => "#101214", icon: "bookmark" },
  comment: { bg: () => "#ffffff", fg: () => "#101214", icon: "comment" },
};
function drawCta(g, s, t, cx, cy) {
  const o = s.cta;
  if (t < o.at || t >= o.end) return;
  const dt = t - o.at, q = clamp(dt / 420), out = clamp((o.end - t) / 240) * sceneOut(s, t), look = CTA_LOOK[o.kind];
  const tapAt = 1050, since = dt - tapAt, pressed = since >= 0;
  const size = Math.round(U * 0.05), h = U * 0.108, ir = h * 0.24;
  g.save();
  g.font = weightOf(o.text, 800) + " " + size + "px " + FONT;
  const tw = Math.min(W * 0.6, g.measureText(o.text).width), w = h * 0.5 + ir * 2 + size * 0.45 + tw + h * 0.55;
  const dip = pressed ? 1 - 0.07 * Math.sin(Math.PI * clamp(since / 280)) : 1, scale = back(q) * dip;
  g.globalAlpha = clamp(q * 3) * out; g.translate(cx, cy); g.scale(scale, scale);
  g.shadowColor = "rgba(0, 0, 0, 0.45)"; g.shadowBlur = U * 0.03; g.shadowOffsetY = U * 0.008;
  g.fillStyle = look.bg(); g.beginPath(); g.roundRect(-w / 2, -h / 2, w, h, h / 2); g.fill();
  g.shadowColor = "transparent";
  // The sign at the left: it answers the tap in its own way.
  const ix = -w / 2 + h * 0.5 + ir, ink = look.fg();
  g.save(); g.translate(ix, 0);
  if (o.kind === "subscribe" && pressed) g.rotate(Math.sin(since / 55) * 0.5 * Math.exp(-since / 420));
  const bump = pressed ? 1 + 0.38 * Math.sin(Math.PI * clamp(since / 360)) : 1;
  g.scale(bump, bump);
  glyph(g, pressed && look.done ? look.done : look.icon, 0, 0, ir, pressed && look.lit ? look.lit : ink);
  g.restore();
  if (o.kind === "like" && pressed && since < 520) {
    const b = since / 520;
    g.fillStyle = look.lit; g.globalAlpha *= 1 - b;
    for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2 + 0.4, d = ir * (1.3 + 1.5 * easeOut(b)); g.beginPath(); g.arc(ix + Math.cos(a) * d, Math.sin(a) * d, ir * 0.16 * (1 - b * 0.6), 0, Math.PI * 2); g.fill(); }
    g.globalAlpha = clamp(q * 3) * out;
  }
  g.fillStyle = ink; g.textAlign = "left"; g.textBaseline = "middle";
  g.fillText(o.text, ix + ir + size * 0.45, size * 0.04, W * 0.6);
  // The tap: a ring that opens out from the button.
  if (pressed && since < 560) { const b = since / 560; g.strokeStyle = "rgba(255, 255, 255, " + (0.75 * (1 - b)).toFixed(3) + ")"; g.lineWidth = U * 0.006; g.beginPath(); g.roundRect(-w / 2 - h * 0.5 * b, -h / 2 - h * 0.5 * b, w + h * b, h + h * b, h / 2 + h * 0.5 * b); g.stroke(); }
  // The finger: a soft dot that comes to the button and taps it.
  const near = clamp((dt - (tapAt - 520)) / 520), gone = clamp(since / 260);
  if (near > 0 && gone < 1) {
    const e = easeOut(near), fx = w * 0.18 + (1 - e) * U * 0.14, fy = h * 0.1 + (1 - e) * U * 0.16;
    g.globalAlpha = clamp(q * 3) * out * near * (1 - gone);
    g.fillStyle = "rgba(255, 255, 255, 0.85)"; g.strokeStyle = "rgba(0, 0, 0, 0.35)"; g.lineWidth = U * 0.004;
    g.beginPath(); g.arc(fx, fy, U * 0.028 * (pressed ? 0.85 : 1), 0, Math.PI * 2); g.fill(); g.stroke();
  }
  g.restore();
  if (q > 0.5) note("the call to action", cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2);
}

// Icons and emoji that pop in beside the words, each on its own word or moment.
const ICON_SPOTS = [[0.76, 0.36], [0.24, 0.4], [0.72, 0.56], [0.28, 0.6], [0.5, 0.33]];
const EMOJI_FONT = '"Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", "Twemoji Mozilla", sans-serif';
function drawIcons(g, s, t) {
  s.icons.forEach((o, k) => {
    if (t < o.at || t >= o.end) return;
    const dt = t - o.at, q = clamp(dt / 440), out = Math.min(clamp((o.end - t) / 220), sceneOut(s, t));
    const [fx, fy] = o.x !== null ? [o.x, o.y] : ICON_SPOTS[k % ICON_SPOTS.length];
    const r = (U * o.size) / 2, x = W * fx, y = H * fy + Math.sin(dt / 520 + k) * U * 0.006, scale = back(q) * easeOut(out);
    if (scale <= 0.01) return;
    g.save();
    g.translate(x, y); g.rotate(Math.sin(dt / 700 + k * 2) * 0.09 - (1 - q) * 0.5); g.scale(scale, scale);
    g.globalAlpha = clamp(q * 3);
    g.shadowColor = "rgba(0, 0, 0, 0.45)"; g.shadowBlur = r * 0.35; g.shadowOffsetY = r * 0.08;
    if (o.emoji) { g.font = Math.round(r * 1.8) + "px " + EMOJI_FONT; g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = "#ffffff"; g.fillText(o.emoji, 0, r * 0.1); }
    else glyph(g, o.icon, 0, 0, r, o.color === "accent" ? theme.accent : o.color);
    g.restore();
    note("an icon", x - r, y - r, x + r, y + r);
  });
}
// Can this computer draw an emoji? One it cannot draw comes out as the same empty box as a letter nobody has.
window.emojiOk = (e) => {
  const c = new OffscreenCanvas(72, 72), g = c.getContext("2d");
  const draw = (ch) => { g.clearRect(0, 0, 72, 72); g.font = "48px " + EMOJI_FONT; g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = "#000"; g.fillText(ch, 36, 38); return g.getImageData(0, 0, 72, 72).data; };
  const a = draw(e), b = draw("\u0378");
  let ink = 0, same = true;
  for (let n = 0; n < a.length; n += 4) { if (a[n + 3] > 30) ink++; if (a[n + 3] !== b[n + 3] || a[n] !== b[n]) same = false; }
  return ink > 40 && !same;
};

// The opener: the channel's logo landing with a ring round it, and its name typed under it.
function drawOpener(g, s, t) {
  const name = s.openerText || BRAND.handle || "", cx = W / 2, cy = H * 0.47;
  g.save();
  let under = cy;
  if (logo) {
    const h = U * 0.3, w = (logo.width / logo.height) * h, q = clamp((t - 80) / 520), sc = q <= 0 ? 0 : back(q);
    g.save(); g.globalAlpha = clamp(q * 3); g.translate(cx, cy); g.scale(sc, sc);
    g.shadowColor = "rgba(0, 0, 0, 0.4)"; g.shadowBlur = U * 0.04; g.shadowOffsetY = U * 0.01;
    g.drawImage(logo, -w / 2, -h / 2, w, h);
    g.restore();
    const sweep = easeInOut((t - 220) / 800);
    if (sweep > 0) { g.strokeStyle = theme.accent; g.lineWidth = Math.max(5, U * 0.012); g.lineCap = "round"; g.beginPath(); g.arc(cx, cy, Math.max(w, h) * 0.68, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * sweep); g.stroke(); }
    under = cy + Math.max(w, h) * 0.68 + U * 0.11;
    note("the opener", cx - Math.max(w, h) * 0.7, cy - Math.max(w, h) * 0.7, cx + Math.max(w, h) * 0.7, cy + Math.max(w, h) * 0.7);
  }
  if (name) {
    let size = Math.round(U * (logo ? 0.062 : 0.1));
    const font = () => weightOf(name, 800) + " " + size + "px " + FONT;
    g.font = font();
    while (g.measureText(name).width > W * 0.8 && size > U * 0.04) { size -= 3; g.font = font(); }
    const chars = [...name], n = clamp(Math.ceil(((t - (logo ? 450 : 150)) / 600) * chars.length), 0, chars.length), full = g.measureText(name).width;
    g.textAlign = "left"; g.textBaseline = "middle"; g.fillStyle = theme.text;
    g.shadowColor = "rgba(0, 0, 0, 0.45)"; g.shadowBlur = U * 0.025;
    if (n) g.fillText(chars.slice(0, n).join(""), cx - full / 2, under);
    const rule = easeOut((t - (logo ? 700 : 400)) / 500);
    if (rule > 0.01) { g.shadowColor = "transparent"; g.fillStyle = theme.accent; const rw = U * 0.16 * rule; g.beginPath(); g.roundRect(cx - rw / 2, under + size * 0.85, rw, Math.max(4, U * 0.008), U * 0.004); g.fill(); }
    note("the opener", cx - full / 2, under - size * 0.6, cx + full / 2, under + size * 0.95);
  }
  g.restore();
}

// A picture filling a part of the frame, cut to it, with the scene's own slow motion.
function coverIn(g, img, [x, y, w, h], m) {
  g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
  const k = Math.max(w / img.width, h / img.height) * m.z, dw = img.width * k, dh = img.height * k;
  g.drawImage(img, x + w / 2 - dw / 2 + m.x * w, y + h / 2 - dh / 2 + m.y * h, dw, dh);
  g.restore();
}
// The small picture of a split, in its corner: where it sits, clear of the apps' own buttons on a tall frame.
function pipBox(corner) {
  const w = W * (W > H ? 0.3 : 0.36), h = W > H ? w * 0.5625 : w * 1.25, right = corner.endsWith("right"), low = corner.startsWith("bottom");
  const x = right ? W * (TALL && low ? 1 - SAFE.right - 0.01 : 0.94) - w : W * 0.06, y = low ? H * (TALL ? 1 - SAFE.bottom - 0.01 : 0.94) - h : H * (TALL ? 0.09 : 0.06);
  return [x, y, w, h];
}

// The words a scene shows on screen, arriving in the scene's own way.
// What moves behind words when a scene has no picture, so it is never still: soft lights
// (the default), a quiet grid drifting upward ("clean"), or flat shapes ("flat").
function drawBackdrop(g, at) {
  const kind = FX.backdrop || "lights", U = Math.min(W, H);
  if (kind === "grid") {
    const step = U * 0.09, off = (at * U * 0.012) % step;
    g.save(); g.strokeStyle = rgba(theme.text, 0.07); g.lineWidth = Math.max(1, U * 0.0016);
    g.beginPath();
    for (let x = (W / 2) % step; x < W; x += step) { g.moveTo(x, 0); g.lineTo(x, H); }
    for (let y = H - off; y > -step; y -= step) { g.moveTo(0, y); g.lineTo(W, y); }
    g.stroke();
    const glow = g.createRadialGradient(W * 0.5, H * 0.35, 0, W * 0.5, H * 0.35, U * 0.9);
    glow.addColorStop(0, rgba(theme.accent, 0.16)); glow.addColorStop(1, rgba(theme.accent, 0));
    g.fillStyle = glow; g.fillRect(0, 0, W, H); g.restore();
    return;
  }
  if (kind === "shapes") {
    // Flat shapes in the accent and the text colour, each drifting and turning on its own
    // clock. They sit on the frame's edges, partly outside it, and stay muted, so they frame
    // the words, captions and cards in the middle and never run behind them.
    const shapes = [[0.02, 0.1, 0.11, 0, 0.11], [0.99, 0.2, 0.08, 1, 0.07], [0.0, 0.93, 0.1, 2, 0.09], [0.98, 0.9, 0.12, 0, 0.05], [0.97, 0.52, 0.05, 3, 0.13], [0.02, 0.5, 0.05, 1, 0.1]];
    g.save();
    // A wide frame's cards run nearly edge to edge: there the shapes keep to the corners.
    (TALL ? shapes : shapes.slice(0, 4)).forEach(([fx, fy, r, kind, sp], i) => {
      const x = W * (fx + 0.015 * Math.sin(at * sp * 3 + i)), y = H * (fy + 0.02 * Math.cos(at * sp * 2.4 + i * 2)), R = U * r;
      g.save(); g.translate(x, y); g.rotate(at * sp * (i % 2 ? -1 : 1));
      g.globalAlpha = i % 3 === 1 ? 0.12 : 0.5;
      g.fillStyle = i % 3 === 1 ? theme.text : theme.accent; g.strokeStyle = g.fillStyle;
      g.beginPath();
      if (kind === 0) { g.arc(0, 0, R, 0, Math.PI * 2); g.fill(); }
      else if (kind === 1) { g.lineWidth = R * 0.28; g.arc(0, 0, R, 0, Math.PI * 2); g.stroke(); }
      else if (kind === 2) { g.roundRect(-R, -R, R * 2, R * 2, R * 0.3); g.fill(); }
      else { g.moveTo(0, -R); g.lineTo(R * 0.87, R * 0.5); g.lineTo(-R * 0.87, R * 0.5); g.closePath(); g.fill(); }
      g.restore();
    });
    g.restore();
    return;
  }
  for (const [fx, fy, r, a, sp] of [[0.2, 0.25, 0.75, 0.3, 0.21], [0.85, 0.6, 0.9, 0.22, 0.16], [0.4, 0.95, 0.7, 0.2, 0.27]]) {
    const x = W * (fx + 0.12 * Math.sin(at * sp * 2 + fx * 9)), y = H * (fy + 0.08 * Math.cos(at * sp * 1.6 + fy * 7));
    const glow = g.createRadialGradient(x, y, 0, x, y, W * r);
    glow.addColorStop(0, rgba(theme.accent, a)); glow.addColorStop(1, rgba(theme.accent, 0));
    g.fillStyle = glow; g.fillRect(0, 0, W, H);
  }
}

function drawText(g, s, t) {
  const step = s.step && !hidden.has("step") ? s.step : null;
  if (!s.text && !step) return;
  let size = Math.round(U * 0.082);
  const heavy = weightOf(s.text, 800);
  // On a tall frame, words in the lower half stay clear of the apps' own buttons at the right.
  const maxW = W * (TALL && s.textPosition !== "top" ? 0.78 : 0.84);
  g.font = heavy + " " + size + "px " + FONT;
  let rows = s.text ? wrap(g, s.text, maxW) : [];
  while (rows.length > 4 && size > U * 0.05) { size -= 4; g.font = heavy + " " + size + "px " + FONT; rows = wrap(g, s.text, maxW); }
  const lineH = size * 1.22;
  let cy = H * POS[s.textPosition] - ((rows.length - 1) * lineH) / 2;
  const kind = s.textAnimation, out = clamp((s.dur - t) / 260);
  // A step's number sits over the words (or alone, larger, where the words would be).
  const discR = step ? U * (rows.length ? 0.052 : 0.085) : 0;
  let discY = rows.length ? cy - lineH / 2 - U * 0.03 - discR : H * POS[s.textPosition];
  // The roof: under the apps' top bar on a tall frame, and a step's disc under the channel's own mark.
  const markOnTop = step && BRAND.watermark && BRAND.watermark.position.startsWith("top") && !s.endCard && !s.opener;
  const roof = markOnTop ? (TALL ? H * 0.09 : U * 0.05) + U * 0.09 : H * (TALL ? SAFE.top + 0.012 : 0.03), topEdge = step ? discY - discR * 1.25 : cy - lineH / 2;
  if (topEdge < roof) { cy += roof - topEdge; discY += roof - topEdge; }
  if (step) {
    drawStep(g, step, W / 2, discY, discR, t, out);
    if (!rows.length) { if (step.of) drawPips(g, step, discY + discR * 1.25 + U * 0.04, t, out); return; }
  }
  const widest = Math.max(...rows.map((r) => r.width));
  note("the words on screen", (W - widest) / 2, cy - lineH / 2, (W + widest) / 2, cy + (rows.length - 1) * lineH + lineH / 2);
  g.save();
  g.textBaseline = "middle"; g.textAlign = "left";
  g.shadowColor = "rgba(0, 0, 0, 0.55)"; g.shadowBlur = U * 0.03; g.shadowOffsetY = U * 0.004;
  const total = s.text.replace(/\s+/g, "").length;
  let typed = 0, nth = 0;
  rows.forEach((row, r) => {
    let x = (W - row.width) / 2;
    const y = cy + r * lineH;
    const p = kind === "none" ? 1 : easeOut((t - 180 - r * 110) / 520);
    for (const w of row.words) {
      g.save();
      let alpha = out, dy = 0, scale = 1, shown = w.word;
      if (kind === "rise") { alpha *= p; dy = (1 - p) * size * 0.6; }
      else if (kind === "fade") alpha *= easeOut((t - 150) / 700);
      else if (kind === "pop") { const q = clamp((t - 150 - r * 90) / 420); alpha *= clamp(q * 3); scale = q <= 0 ? 0.6 : back(q); }
      else if (kind === "type") {
        const chars = [...w.word];
        const n = clamp(Math.floor(((t - 200) / Math.max(600, Math.min(1500, total * 55))) * total) - typed, 0, chars.length);
        shown = chars.slice(0, n).join(""); typed += chars.length;
      }
      g.globalAlpha = clamp(alpha);
      g.translate(x + w.w / 2, y + dy); g.scale(scale, scale);
      // A stressed word takes the accent colour.
      g.fillStyle = s.textStress?.includes(nth++) ? theme.accent : theme.text;
      if (shown) g.fillText(shown, -w.w / 2, 0);
      g.restore();
      x += w.w + row.space;
    }
  });
  // A short rule in the accent colour, growing in under the words.
  const rule = easeOut((t - 420) / 500) * out;
  if (step?.of) drawPips(g, step, cy + (rows.length - 1) * lineH + lineH * 0.78, t, out);
  else if (rule > 0.01) {
    g.shadowColor = "transparent"; g.globalAlpha = rule; g.fillStyle = theme.accent;
    const rw = U * 0.14 * rule, ry = cy + (rows.length - 1) * lineH + lineH * 0.78;
    g.beginPath(); g.roundRect(W / 2 - rw / 2, ry, rw, Math.max(4, U * 0.008), U * 0.004); g.fill();
  }
  if (s.endCard) {
    // The end card: the logo above the words, the handle under them.
    const show = easeOut((t - 250) / 500) * out;
    g.shadowColor = "rgba(0, 0, 0, 0.45)"; g.shadowBlur = U * 0.02; g.globalAlpha = clamp(show);
    if (logo) { const h = U * 0.2, w = (logo.width / logo.height) * h; g.drawImage(logo, W / 2 - w / 2, cy - lineH / 2 - U * 0.06 - h, w, h); }
    const underRule = cy + (rows.length - 1) * lineH + lineH * 0.78;
    if (BRAND.handle) {
      g.font = "700 " + Math.round(U * 0.05) + "px " + FONT; g.textAlign = "center"; g.fillStyle = theme.accent;
      g.fillText(BRAND.handle, W / 2, underRule + U * 0.075);
      const hw = g.measureText(BRAND.handle).width;
      note("the end card", W / 2 - hw / 2, underRule + U * 0.045, W / 2 + hw / 2, underRule + U * 0.105);
    }
    if (logo) { const h = U * 0.2, w = (logo.width / logo.height) * h; note("the end card", W / 2 - w / 2, cy - lineH / 2 - U * 0.06 - h, W / 2 + w / 2, cy - lineH / 2 - U * 0.06); }
    // The button under them.
    if (s.cta && !hidden.has("cta")) { g.restore(); drawCta(g, s, t, W / 2, underRule + (BRAND.handle ? U * 0.2 : U * 0.13)); return; }
  }
  g.restore();
}

// One scene, whole, at t milliseconds into it, on g.
// bare: the picture alone, with no words and no shade for words (the cover draws its own).
async function drawScene(g, s, t, bare) {
  const p = t / s.dur;
  g.save();
  g.fillStyle = "#000"; g.fillRect(0, 0, W, H);
  const img = await picture(s, t);
  // Where the picture sits in the frame: what a callout's place on the picture is measured from.
  let rect = { l: 0, t: 0, w: W, h: H, unit: U / W };
  const split = s.split?.media && !hidden.has("split") ? s.split : null, img2 = split ? await picture(s, t, true) : null;
  if (img) {
    const m = motionAt(s.motion, p);
    const put = (scale, amount) => {
      const w = img.width * scale * (1 + (m.z - 1) * amount), h = img.height * scale * (1 + (m.z - 1) * amount), l = W / 2 - w / 2 + m.x * W * amount, tp = H / 2 - h / 2 + m.y * H * amount;
      g.drawImage(img, l, tp, w, h);
      return { l, t: tp, w, h, unit: U / (img.width * scale) };
    };
    if (img2 && split.layout !== "pip") {
      // Two pictures: the frame closes from one to both, the second arriving from its edge.
      const e = easeInOut((t - 100) / 620), stack = split.layout === "stack", cut = stack ? H - (H / 2) * e : W - (W / 2) * e;
      coverIn(g, img, stack ? [0, 0, W, cut] : [0, 0, cut, H], m);
      coverIn(g, img2, stack ? [0, cut, W, H / 2] : [cut, 0, W / 2, H], m);
      const line = Math.max(4, U * 0.008);
      g.fillStyle = "rgba(255, 255, 255, " + e.toFixed(3) + ")";
      if (stack) g.fillRect(0, cut - line / 2, W, line); else g.fillRect(cut - line / 2, 0, line, H);
    } else if (s.fit === "contain") {
      // The whole picture, over a soft enlarged copy of itself that fills the frame.
      g.save(); g.filter = "blur(" + Math.round(U * 0.045) + "px) brightness(0.55) saturate(1.2)";
      const c = Math.max(W / img.width, H / img.height) * 1.18;
      g.drawImage(img, W / 2 - (img.width * c) / 2, H / 2 - (img.height * c) / 2, img.width * c, img.height * c);
      g.restore();
      rect = s.camera ? putCamera(g, img, Math.min(W / img.width, H / img.height), cameraAt(s, p)) : put(Math.min(W / img.width, H / img.height), 0.45);
    } else rect = s.camera ? putCamera(g, img, Math.max(W / img.width, H / img.height), cameraAt(s, p)) : put(Math.max(W / img.width, H / img.height), 1);
    if (img2 && split.layout === "pip") {
      // A small picture in a corner, landing with a bounce, in a white edge.
      const [x, y, w, h] = pipBox(split.corner), q = clamp((t - 200) / 460), sc = q <= 0 ? 0 : 0.6 + 0.4 * back(q), edge = Math.max(4, U * 0.008);
      if (sc > 0) {
        g.save(); g.globalAlpha = clamp(q * 3); g.translate(x + w / 2, y + h / 2); g.scale(sc, sc); g.translate(-(x + w / 2), -(y + h / 2));
        g.shadowColor = "rgba(0, 0, 0, 0.5)"; g.shadowBlur = U * 0.04; g.shadowOffsetY = U * 0.01;
        g.fillStyle = "#ffffff"; g.beginPath(); g.roundRect(x - edge, y - edge, w + edge * 2, h + edge * 2, U * 0.03); g.fill();
        g.shadowColor = "transparent"; g.beginPath(); g.roundRect(x, y, w, h, U * 0.024); g.clip();
        coverIn(g, img2, [x, y, w, h], m);
        g.restore();
        if (!bare) note("the small picture", x - edge, y - edge, x + w + edge, y + h + edge);
      }
    }
    // Shade behind the words, so they read on any picture.
    const shade = (y0, y1, a) => { const gr = g.createLinearGradient(0, y0, 0, y1); gr.addColorStop(0, "rgba(0, 0, 0, " + a + ")"); gr.addColorStop(1, "rgba(0, 0, 0, 0)"); g.fillStyle = gr; g.fillRect(0, Math.min(y0, y1), W, Math.abs(y1 - y0)); };
    if (bare) { /* the cover shades for its own title */ }
    else if (s.text && s.textPosition === "top") shade(0, H * 0.48, 0.62);
    else if (s.text && s.textPosition === "middle") { g.fillStyle = "rgba(0, 0, 0, 0.34)"; g.fillRect(0, 0, W, H); }
    else if (s.text && s.textPosition === "bottom") shade(H, H * 0.5, 0.66);
    // A counting number or a quote reads over a darkened picture.
    if (!bare && ["stat", "quote", "chart", "diagram", "code"].some((k) => s[k] && !hidden.has(k)) && s.textPosition !== "middle") { g.fillStyle = "rgba(0, 0, 0, 0.5)"; g.fillRect(0, 0, W, H); }
    if (!bare && T.captions.style !== "none" && s.say) T.captions.position === "top" ? shade(0, H * 0.4, 0.4) : T.captions.position === "bottom" ? shade(H, H * 0.52, 0.5) : null;
  } else {
    // No picture: the theme's own colours, with slow lights so it is never still.
    const gr = g.createLinearGradient(0, 0, W * 0.4, H);
    gr.addColorStop(0, theme.background[0]); gr.addColorStop(1, theme.background[1]);
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    drawBackdrop(g, (s.start + t) / 1000);
  }
  if (!bare && s.opener) drawOpener(g, s, t);
  if (!bare) drawText(g, s, t);
  if (!bare) {
    // The names of a split's two pictures, beside the line where they meet.
    if (split && img2 && split.labels.length) {
      const a = (t - 650) / 320, size = U * 0.036, alpha = Math.min(a, sceneOut(s, t));
      g.save();
      if (split.layout === "stack") { pill(g, split.labels[0], W * 0.07 + size * 2, H / 2 - size * 1.6, size, alpha, "a split's label"); if (split.labels[1]) pill(g, split.labels[1], W * 0.07 + size * 2, H / 2 + size * 1.6, size, alpha, "a split's label"); }
      else if (split.layout === "side") { const y = H * (TALL ? 0.1 : 0.07); pill(g, split.labels[0], W * 0.25, y, size, alpha, "a split's label"); if (split.labels[1]) pill(g, split.labels[1], W * 0.75, y, size, alpha, "a split's label"); }
      else { const [x, y, w, h] = pipBox(split.corner); pill(g, split.labels.at(-1), x + w / 2, y + h - size * 1.3, size * 0.9, alpha, "a split's label"); }
      g.restore();
    }
    if (s.stat && !hidden.has("stat")) drawStat(g, s, t);
    if (s.quote && !hidden.has("quote")) drawQuote(g, s, t);
    if (s.chart && !hidden.has("chart")) drawChart(g, s, t);
    if (s.diagram && !hidden.has("diagram")) drawDiagram(g, s, t);
    if (s.code && !hidden.has("code")) drawCode(g, s, t);
    if (s.callouts.length && !hidden.has("callouts")) drawCallouts(g, s, t, rect);
    if (s.icons.length && !hidden.has("icons")) drawIcons(g, s, t);
    if (s.lowerThird && !hidden.has("lowerThird")) drawLowerThird(g, s, t);
    if (s.cta && !s.endCard && !hidden.has("cta")) drawCta(g, s, t, W / 2, H * lowSlot(s));
  }
  g.restore();
}

// Captions. Each style draws the same group of words its own way.
function drawCaption(c, at) {
  const style = T.captions.style;
  if (style === "none" || !c) return 0;
  const upper = T.captions.uppercase && !/[ऀ-ॿ]/.test(c.words.map((w) => w.text).join(""));
  const text = (w) => (upper ? w.text.toUpperCase() : w.text);
  const active = c.words.reduce((n, w, i) => (w.at <= at ? i : n), -1);
  const enter = easeOut((at - c.start) / 160);
  const big = { pop: 0.15, minimal: 0.042, bar: 0.052, marker: 0.058 }[style] || 0.074;
  let size = Math.round(U * big);
  const weight = weightOf(c.words.map((w) => w.text).join(" "), style === "minimal" ? 600 : style === "bar" ? 700 : 800);
  const shown = style === "typewriter" ? c.words.slice(0, Math.max(0, active) + 1) : c.words;
  ctx.save();
  ctx.font = weight + " " + size + "px " + FONT;
  // On a tall frame, captions in the lower half stay clear of the apps' own buttons at the
  // right; a style that draws a plate behind the words leaves room for it.
  const plate = style === "bar" ? size * 0.65 : style === "marker" ? size * 0.5 : style === "box" ? size * 0.16 : ["karaoke", "pop", "outline", "typewriter"].includes(style) ? size * 0.085 : 0;
  const maxW = TALL && T.captions.position !== "top" ? W * 0.78 - plate * 2 : W * 0.86;
  let rows = wrap(ctx, c.words.map(text).join(" "), maxW);
  while ((rows.length > 2 || rows.some((r) => r.width > maxW)) && size > U * 0.034) { size -= 3; ctx.font = weight + " " + size + "px " + FONT; rows = wrap(ctx, c.words.map(text).join(" "), maxW); }
  const lineH = size * 1.28, cy = H * POS[T.captions.position] - ((rows.length - 1) * lineH) / 2;
  ctx.textBaseline = "middle"; ctx.textAlign = "left"; ctx.lineJoin = "round";
  ctx.translate(W / 2, cy); ctx.scale(0.94 + 0.06 * enter, 0.94 + 0.06 * enter); ctx.translate(-W / 2, -cy);
  ctx.globalAlpha = clamp(enter * 1.5);
  const widest = Math.max(...rows.map((r) => r.width));
  const padX = size * 0.5, padY = size * 0.26;
  if (style === "bar") {
    ctx.fillStyle = "rgba(12, 14, 18, 0.82)";
    ctx.beginPath(); ctx.roundRect(W / 2 - widest / 2 - padX * 1.3, cy - lineH / 2 - padY, widest + padX * 2.6, rows.length * lineH + padY * 2, size * 0.55); ctx.fill();
  }
  let i = 0;
  rows.forEach((row, r) => {
    let x = (W - row.width) / 2;
    const y = cy + r * lineH;
    if (style === "marker") { ctx.fillStyle = theme.accent; ctx.beginPath(); ctx.roundRect(x - padX, y - lineH / 2 + size * 0.04, row.width + padX * 2, lineH - size * 0.08, size * 0.22); ctx.fill(); }
    for (const w of row.words) {
      const on = i === active, said = i <= active, visible = i < shown.length;
      if (visible) {
        ctx.save();
        if (style === "box" && on) { ctx.fillStyle = theme.accent; ctx.beginPath(); ctx.roundRect(x - size * 0.16, y - lineH / 2 + size * 0.06, w.w + size * 0.32, lineH - size * 0.12, size * 0.2); ctx.fill(); }
        if (style === "pop") { const q = back(clamp((at - c.start) / 220)); ctx.translate(x + w.w / 2, y); ctx.scale(q, q); ctx.translate(-(x + w.w / 2), -y); }
        const stroke = ["karaoke", "pop", "box", "outline", "typewriter"].includes(style);
        if (stroke && !(style === "box" && on)) { ctx.strokeStyle = "rgba(0, 0, 0, 0.92)"; ctx.lineWidth = size * 0.17; ctx.strokeText(w.word, x, y); }
        else if (style === "minimal") { ctx.shadowColor = "rgba(0, 0, 0, 0.85)"; ctx.shadowBlur = size * 0.35; ctx.shadowOffsetY = size * 0.05; }
        // A stressed word ("*word*" in what is said) takes the accent colour in every style.
        const stressed = !!c.words[i]?.stress;
        ctx.fillStyle = style === "karaoke" ? (on || stressed ? theme.accent : "#ffffff")
          : style === "pop" ? (stressed ? theme.accent : "#ffffff")
          : style === "box" ? (on ? onAccent : stressed ? theme.accent : "#ffffff")
          : style === "bar" ? (stressed ? theme.accent : said ? "#ffffff" : "rgba(255, 255, 255, 0.5)")
          : style === "marker" ? onAccent
          : stressed ? theme.accent : "#ffffff";
        if (style === "marker" && !said) ctx.globalAlpha *= 0.62;
        ctx.fillText(w.word, x, y);
        if (style === "marker" && stressed) ctx.fillRect(x, y + size * 0.44, w.w, Math.max(3, size * 0.08));
        ctx.restore();
      }
      x += w.w + row.space; i++;
    }
  });
  ctx.restore();
  note("a caption", W / 2 - widest / 2 - plate, cy - lineH / 2 - (style === "bar" ? padY : 0), W / 2 + widest / 2 + plate, cy + (rows.length - 1) * lineH + lineH / 2 + (style === "bar" ? padY : 0));
  return widest / W;
}
// The widest any caption gets, as a share of the frame: what the check judges "fits" by.
window.captionFit = () => Math.max(0, ...T.captionList.map((c) => drawCaption(c, c.end - 1)));

function place(layer, { x = 0, y = 0, scale = 1, alpha = 1, blur = 0 }) {
  ctx.save();
  ctx.globalAlpha = clamp(alpha);
  if (blur > 0.4) ctx.filter = "blur(" + blur.toFixed(1) + "px)";
  ctx.translate(W / 2 + x, H / 2 + y); ctx.scale(scale, scale);
  ctx.drawImage(layer, -W / 2, -H / 2);
  ctx.restore();
}

// The channel's mark in a corner: the logo, the handle, or both. A tall frame keeps it
// clear of the apps' own buttons. Returns the box it took.
let markOff = false; // only the proof below switches the mark off
function drawMark() {
  const m = BRAND.watermark;
  if (!m || markOff || (!logo && !BRAND.handle)) return null;
  const tall = H > W * 1.5, pad = U * 0.05, h = U * 0.075, size = Math.round(U * 0.036);
  ctx.save();
  ctx.font = "700 " + size + "px " + FONT;
  const lw = logo ? (logo.width / logo.height) * h : 0, tw = BRAND.handle ? ctx.measureText(BRAND.handle).width : 0, gap = logo && BRAND.handle ? size * 0.45 : 0;
  const w = lw + gap + tw;
  const low = m.position.startsWith("bottom");
  const x = m.position.endsWith("right") ? (tall && low ? W * (1 - SAFE.right - 0.01) : W - pad) - w : pad, y = low ? (tall ? H * (1 - SAFE.bottom - 0.005) : H - pad) - h : tall ? H * 0.09 : pad;
  ctx.globalAlpha = m.opacity;
  if (logo) ctx.drawImage(logo, x, y, lw, h);
  if (BRAND.handle) {
    ctx.textBaseline = "middle"; ctx.textAlign = "left"; ctx.shadowColor = "rgba(0, 0, 0, 0.65)"; ctx.shadowBlur = size * 0.45; ctx.shadowOffsetY = size * 0.05;
    ctx.fillStyle = "#ffffff"; ctx.fillText(BRAND.handle, x + lw + gap, y + h / 2);
  }
  ctx.restore();
  note("your logo and handle", x, y, x + w, y + h);
  return { x: Math.floor(x), y: Math.floor(y), w: Math.ceil(w), h: Math.ceil(h) };
}
// How much the mark changes its own corner: what the check reads to know it is on the picture.
window.markProof = async (i) => {
  await window.render(i);
  const box = drawMark();
  if (!box) return null;
  const read = () => ctx.getImageData(box.x, box.y, box.w, box.h).data;
  const withMark = read();
  markOff = true; await window.render(i); markOff = false;
  const without = read();
  let diff = 0;
  for (let n = 0; n < without.length; n += 4) diff += Math.abs(without[n] - withMark[n]) + Math.abs(without[n + 1] - withMark[n + 1]) + Math.abs(without[n + 2] - withMark[n + 2]);
  return { changed: diff / (without.length * 0.75) / 255, share: (box.w * box.h) / (W * H) };
};

// The cover: one picture from the reel with a large title over it, made to be read small.
window.cover = async () => {
  const c = T.cover, s = T.scenes.find((x) => x.id === c.scene) || T.scenes.find((x) => x.media && !x.endCard) || T.scenes[0];
  const t = Math.min(Math.max(0, s.dur - 1), c.at !== undefined ? c.at * 1000 : s.dur * 0.5);
  await drawScene(gA, s, t, true);
  ctx.drawImage(layerA, 0, 0);
  lookUnderWords(s.start + t);
  const where = c.textPosition || "middle";
  ctx.save();
  ctx.fillStyle = "rgba(0, 0, 0, 0.38)"; ctx.fillRect(0, 0, W, H);
  let size = Math.round(U * 0.135);
  const heavy = weightOf(c.text, 800), maxW = W * 0.86;
  ctx.font = heavy + " " + size + "px " + FONT;
  let rows = wrap(ctx, c.text, maxW);
  while ((rows.length > 4 || rows.some((r) => r.width > maxW)) && size > U * 0.06) { size -= 4; ctx.font = heavy + " " + size + "px " + FONT; rows = wrap(ctx, c.text, maxW); }
  const lineH = size * 1.16, cy = H * POS[where] - ((rows.length - 1) * lineH) / 2;
  ctx.textBaseline = "middle"; ctx.textAlign = "left"; ctx.lineJoin = "round";
  ctx.shadowColor = "rgba(0, 0, 0, 0.7)"; ctx.shadowBlur = U * 0.035; ctx.shadowOffsetY = U * 0.006;
  let nth = 0;
  rows.forEach((row, r) => {
    let x = (W - row.width) / 2;
    for (const w of row.words) { ctx.fillStyle = c.stress?.includes(nth++) ? theme.accent : "#ffffff"; ctx.fillText(w.word, x, cy + r * lineH); x += w.w + row.space; }
  });
  ctx.shadowColor = "transparent"; ctx.fillStyle = theme.accent;
  const rw = U * 0.2;
  ctx.beginPath(); ctx.roundRect(W / 2 - rw / 2, cy + (rows.length - 1) * lineH + lineH * 0.74, rw, Math.max(5, U * 0.011), U * 0.006); ctx.fill();
  ctx.restore();
  drawMark();
  return canvas.toDataURL("image/jpeg", 0.95);
};

// The look. Each part is drawn only when the reel asks for it, and always the same way
// for the same frame, so a reel made twice is the same reel.
const rand = (seed) => () => { seed = (seed + 0x6d2b79f5) | 0; let x = Math.imul(seed ^ (seed >>> 15), 1 | seed); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };
const small = new OffscreenCanvas(Math.round(W / 4), Math.round(H / 4)), gs = small.getContext("2d");
const GRADE = { warm: ["rgb(255, 176, 96)", 0.16, "rgb(255, 240, 220)"], gold: ["rgb(255, 196, 64)", 0.22, "rgb(255, 234, 196)"], cool: ["rgb(110, 160, 255)", 0.14, "rgb(228, 238, 255)"] };
const motes = (() => { const r = rand(7); return Array.from({ length: 46 }, () => [r(), r(), r(), r(), r()]); })();
const grainTiles = FX.grain > 0 ? [11, 23, 37, 51].map((seed) => {
  const r = rand(seed), tile = new OffscreenCanvas(256, 256), g = tile.getContext("2d"), d = g.createImageData(256, 256);
  for (let i = 0; i < d.data.length; i += 4) { const v = 128 + (r() - 0.5) * 170; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; }
  g.putImageData(d, 0, 0);
  return tile;
}) : [];
let lookOff = false; // only the proof below switches the look off

function lookUnderWords(at) {
  if (lookOff) return;
  if (FX.glow > 0) {
    // Bright parts spill a soft light: a blurred copy of the highlights, added back.
    gs.filter = "blur(" + (U * 0.012).toFixed(1) + "px) contrast(1.9) brightness(0.8)";
    gs.drawImage(canvas, 0, 0, small.width, small.height); gs.filter = "none";
    ctx.save(); ctx.globalCompositeOperation = "screen"; ctx.globalAlpha = 0.55 * FX.glow; ctx.imageSmoothingQuality = "high";
    ctx.drawImage(small, 0, 0, W, H); ctx.restore();
  }
  const grade = GRADE[FX.grade];
  if (grade) {
    ctx.save();
    ctx.globalCompositeOperation = "soft-light"; ctx.globalAlpha = grade[1]; ctx.fillStyle = grade[0]; ctx.fillRect(0, 0, W, H);
    ctx.globalCompositeOperation = "multiply"; ctx.globalAlpha = 0.5; ctx.fillStyle = grade[2]; ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }
  if (FX.particles === "dust") {
    ctx.save(); ctx.globalCompositeOperation = "screen";
    for (const [a, b, c, d, e] of motes) {
      const x = W * (a + 0.03 * Math.sin(at * 0.0004 * (0.5 + c) + b * 6.28)), y = H * ((((b - at * 0.000012 * (0.4 + d)) % 1) + 1) % 1);
      const rad = U * (0.004 + 0.009 * e), glint = 0.2 + 0.5 * Math.abs(Math.sin(at * 0.001 * (0.3 + c) + a * 9));
      const dot = ctx.createRadialGradient(x, y, 0, x, y, rad);
      dot.addColorStop(0, "rgba(255, 238, 205, " + glint.toFixed(3) + ")"); dot.addColorStop(1, "rgba(255, 238, 205, 0)");
      ctx.fillStyle = dot; ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }
    ctx.restore();
  } else if (FX.particles === "petals") {
    ctx.save();
    for (const [a, b, c, d, e] of motes.slice(0, 16)) {
      const fall = (((b + at * 0.00004 * (0.6 + d)) % 1.1) + 1.1) % 1.1 - 0.05;
      const x = W * (a + 0.06 * Math.sin(at * 0.0006 * (0.5 + c) + b * 6.28)), y = H * fall;
      const w = U * (0.02 + 0.018 * e), turn = at * 0.0012 * (c - 0.5) * 2 + a * 6, flutter = 0.35 + 0.65 * Math.abs(Math.cos(at * 0.0015 * (0.5 + d) + e * 5));
      ctx.save(); ctx.translate(x, y); ctx.rotate(turn); ctx.scale(1, flutter);
      const leaf = ctx.createLinearGradient(-w, 0, w, 0);
      leaf.addColorStop(0, rgba(theme.accent, 0.85)); leaf.addColorStop(1, rgba(theme.accent, 0.55));
      ctx.fillStyle = leaf; ctx.shadowColor = "rgba(0, 0, 0, 0.25)"; ctx.shadowBlur = w * 0.5;
      ctx.beginPath(); ctx.moveTo(-w, 0); ctx.quadraticCurveTo(0, -w * 0.9, w, 0); ctx.quadraticCurveTo(0, w * 0.9, -w, 0); ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }
  if (FX.vignette > 0) {
    const far = Math.hypot(W, H) / 2, edge = ctx.createRadialGradient(W / 2, H / 2, far * 0.42, W / 2, H / 2, far * 1.02);
    edge.addColorStop(0, "rgba(0, 0, 0, 0)"); edge.addColorStop(1, "rgba(0, 0, 0, " + (0.78 * FX.vignette).toFixed(3) + ")");
    ctx.fillStyle = edge; ctx.fillRect(0, 0, W, H);
  }
}
function lookOverAll(i) {
  if (lookOff || !grainTiles.length) return;
  // Film grain: a different speckle on every frame, over the whole picture.
  const r = rand(i * 7919 + 3), k = U / 560;
  ctx.save(); ctx.globalCompositeOperation = "overlay"; ctx.globalAlpha = 0.42 * FX.grain;
  ctx.translate(-r() * 256 * k, -r() * 256 * k); ctx.scale(k, k);
  ctx.fillStyle = ctx.createPattern(grainTiles[i % grainTiles.length], "repeat");
  ctx.fillRect(0, 0, W / k + 256, H / k + 256);
  ctx.restore();
}
// How much the look changes a frame, and how much darker its corners are than its middle:
// what the check reads to know the look is really in the picture.
window.lookProof = async (i) => {
  const shot = async (off) => { lookOff = off; await window.render(i); lookOff = false; gs.filter = "none"; gs.drawImage(canvas, 0, 0, small.width, small.height); return gs.getImageData(0, 0, small.width, small.height).data; };
  const plain = await shot(true), styled = await shot(false);
  let diff = 0;
  for (let n = 0; n < plain.length; n += 4) diff += Math.abs(plain[n] - styled[n]) + Math.abs(plain[n + 1] - styled[n + 1]) + Math.abs(plain[n + 2] - styled[n + 2]);
  const lightAt = (d, fx, fy) => { let sum = 0, count = 0; const x0 = Math.floor(small.width * fx), y0 = Math.floor(small.height * fy); for (let y = y0; y < y0 + small.height * 0.08; y++) for (let x = x0; x < x0 + small.width * 0.08; x++) { const n = (y * small.width + x) * 4; sum += d[n] + d[n + 1] + d[n + 2]; count += 3; } return sum / count; };
  const corners = (d) => (lightAt(d, 0, 0) + lightAt(d, 0.92, 0) + lightAt(d, 0, 0.92) + lightAt(d, 0.92, 0.92)) / 4;
  return { changed: diff / (plain.length * 0.75) / 255, cornersPlain: corners(plain), cornersStyled: corners(styled) };
};

window.render = async (i) => {
  const at = (i * 1000) / fps;
  const s = T.scenes.findLast((x) => x.start <= at) || T.scenes[0];
  const t = at - s.start;
  ctx.fillStyle = "#000"; ctx.fillRect(0, 0, W, H);
  const prev = T.scenes[s.index - 1];
  if (prev && s.transitionMs && t < s.transitionMs) {
    await drawScene(gA, prev, prev.dur + t);
    await drawScene(gB, s, t);
    const q = easeInOut(t / s.transitionMs), kind = s.transition;
    const slide = { "slide-left": [-1, 0], "slide-right": [1, 0], "slide-up": [0, -1], "slide-down": [0, 1] }[kind];
    if (slide) {
      place(layerA, { x: slide[0] * q * W, y: slide[1] * q * H });
      place(layerB, { x: -slide[0] * (1 - q) * W, y: -slide[1] * (1 - q) * H });
    } else if (kind === "zoom") {
      place(layerA, { scale: 1 + 0.35 * q, alpha: 1 - q, blur: q * U * 0.012 });
      place(layerB, { scale: 0.82 + 0.18 * q, alpha: q });
    } else if (kind === "blur") {
      place(layerA, { blur: q * U * 0.04 });
      place(layerB, { alpha: q, blur: (1 - q) * U * 0.04 });
    } else if (kind === "wipe" || kind === "iris") {
      place(layerA, {});
      ctx.save(); ctx.beginPath();
      if (kind === "wipe") { ctx.moveTo(0, 0); ctx.lineTo(q * W * 1.3, 0); ctx.lineTo(q * W * 1.3 - W * 0.3, H); ctx.lineTo(0, H); }
      else ctx.arc(W / 2, H / 2, q * Math.hypot(W, H) * 0.52, 0, Math.PI * 2);
      ctx.clip(); ctx.drawImage(layerB, 0, 0); ctx.restore();
    } else if (kind === "dissolve") {
      // One picture melts into the next, with a soft light of both at the middle.
      place(layerA, {});
      place(layerB, { alpha: q });
      const bell = Math.sin(Math.PI * clamp(t / s.transitionMs));
      ctx.save(); ctx.globalCompositeOperation = "screen"; ctx.globalAlpha = 0.26 * bell; ctx.filter = "blur(" + (U * 0.03).toFixed(1) + "px) brightness(1.1)";
      ctx.drawImage(layerA, 0, 0); ctx.drawImage(layerB, 0, 0); ctx.restore();
    } else if (kind === "flash") {
      place(q < 0.5 ? layerA : layerB, {});
      ctx.fillStyle = "rgba(255, 255, 255, " + (1 - Math.abs(q - 0.5) * 2).toFixed(3) + ")"; ctx.fillRect(0, 0, W, H);
    } else {
      place(layerA, {});
      place(layerB, { alpha: q });
    }
  } else {
    await drawScene(gA, s, t);
    ctx.drawImage(layerA, 0, 0);
  }
  lookUnderWords(at);
  drawCaption(T.captionList.find((c) => at >= c.start && at < c.end), at);
  if (T.progress) {
    ctx.fillStyle = "rgba(255, 255, 255, 0.22)"; ctx.fillRect(0, H - U * 0.008, W, U * 0.008);
    ctx.fillStyle = theme.accent; ctx.fillRect(0, H - U * 0.008, W * clamp(at / T.total), U * 0.008);
  }
  if (!s.endCard && !s.opener) drawMark();
  // The reel opens from black and closes to black.
  const edge = Math.min(clamp(at / 300), clamp((T.total - at) / 350));
  if (edge < 1) { ctx.fillStyle = "rgba(0, 0, 0, " + (1 - edge).toFixed(3) + ")"; ctx.fillRect(0, 0, W, H); }
  lookOverAll(i);
  return canvas.toDataURL("image/jpeg", 0.93);
};
// Proof that each graphic is on the picture: the same frame drawn with it and without it.
// "changed" is the share of the frame's points that differ.
window.graphicsProof = async () => {
  const shot = async (i) => { await window.render(i); gs.filter = "none"; gs.drawImage(canvas, 0, 0, small.width, small.height); return gs.getImageData(0, 0, small.width, small.height).data; };
  const found = [];
  for (const s of T.scenes) {
    const whole = { at: 0, end: s.dur };
    const kinds = { callouts: s.callouts[0], lowerThird: s.lowerThird, step: s.step && whole, stat: s.stat && whole, quote: s.quote && whole, chart: s.chart && whole, diagram: s.diagram && whole, code: s.code && whole, cta: s.cta, icons: s.icons[0], split: s.split?.media && whole };
    for (const [kind, o] of Object.entries(kinds)) {
      if (!o) continue;
      const t = clamp(o.at + Math.min(1500, (Math.min(o.end, s.dur) - o.at) * 0.6), Math.min(s.transitionMs + 40, s.dur - 320), s.dur - 320);
      const i = Math.round(((s.start + t) / 1000) * fps);
      const a = await shot(i);
      hidden.add(kind); const b = await shot(i); hidden.delete(kind);
      let changed = 0;
      for (let n = 0; n < a.length; n += 4) if (Math.abs(a[n] - b[n]) + Math.abs(a[n + 1] - b[n + 1]) + Math.abs(a[n + 2] - b[n + 2]) > 36) changed++;
      found.push({ scene: s.id, kind, changed: changed / (a.length / 4) });
    }
  }
  return found;
};
// Proof that words and marks stay clear of where the apps draw their own buttons: frames
// from every scene and every caption are drawn, and each thing's box is held against the zones.
window.safeProof = async () => {
  const worst = new Map();
  const times = new Set();
  for (const s of T.scenes) {
    const lo = Math.min(s.transitionMs + 60, s.dur - 320), hi = s.dur - 320;
    const add = (t) => times.add(Math.round(((s.start + clamp(t, lo, hi)) / 1000) * fps));
    add(s.dur * 0.55); add(hi);
    for (const o of [...s.callouts, ...s.icons, s.lowerThird, s.cta].filter(Boolean)) add(o.at + Math.min(1500, (Math.min(o.end, s.dur) - o.at) * 0.6));
  }
  for (const c of T.captionList) times.add(Math.max(0, Math.round(((c.end - 40) / 1000) * fps)));
  for (const i of times) {
    gathered = [];
    await window.render(Math.min(i, Math.ceil((T.total / 1000) * fps) - 1));
    const at = (i * 1000) / fps, scene = (T.scenes.findLast((x) => x.start <= at) || T.scenes[0]).id;
    for (const b of gathered) {
      const over = { top: SAFE.top - b.y0, bottom: b.y1 - (1 - SAFE.bottom), left: SAFE.left - b.x0, right: b.y1 > SAFE.rightFrom ? b.x1 - (1 - SAFE.right) : 0 };
      for (const [zone, by] of Object.entries(over)) {
        if (by <= 0.004) continue;
        const key = b.what + "|" + scene + "|" + zone;
        if (!worst.has(key) || worst.get(key).by < by) worst.set(key, { what: b.what, scene, zone, by });
      }
    }
    gathered = null;
  }
  return { frames: times.size, breaches: [...worst.values()] };
};
await document.fonts.ready;
// Can this computer draw a script? A missing typeface draws every letter as the same empty box.
ctx.font = "700 100px " + FONT;
window.scriptOk = (a, b) => Math.abs(ctx.measureText(a).width - ctx.measureText(b).width) > 0.5 || Math.abs(ctx.measureText(a).width - ctx.measureText("\u0378").width) > 0.5;
// The serif and the Sanskrit typeface really loaded (true when the reel does not ask for them).
window.typeOk = () => !SERIF || (document.fonts.check('400 40px "Judson"') && document.fonts.check('400 40px "Tiro Devanagari Sanskrit"'));
window.ready = true;
