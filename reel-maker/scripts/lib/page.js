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
// The channel's own marks: a logo and a handle, in a corner of every frame and large on the end card.
const BRAND = T.brand || {};
const logo = BRAND.logo ? await bitmap("/media/" + BRAND.logo) : null;
async function picture(s, t) {
  if (!s.media) return null;
  if (s.media.kind === "image") return stills.get(s.id);
  const n = clamp(Math.floor((t / 1000) * fps) + 1, 1, s.media.frames);
  const url = "/media/" + s.media.dir + "/" + String(n).padStart(5, "0") + ".jpg";
  if (recent.has(url)) return recent.get(url);
  const b = await bitmap(url);
  recent.set(url, b);
  if (recent.size > 6) { const k = recent.keys().next().value; recent.get(k)?.close(); recent.delete(k); }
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
  const e = easeInOut(p), a = s.camera.from, b = s.camera.to;
  return { x: a.x + (b.x - a.x) * e, y: a.y + (b.y - a.y) * e, zoom: a.zoom * Math.pow(b.zoom / a.zoom, e) };
}
function putCamera(g, img, base, c) {
  const w = img.width * base * c.zoom, h = img.height * base * c.zoom;
  const along = (size, frame, at) => (size >= frame ? clamp(frame / 2 - at * size, frame - size, 0) : (frame - size) / 2);
  g.drawImage(img, along(w, W, c.x), along(h, H, c.y), w, h);
}

// The words a scene shows on screen, arriving in the scene's own way.
function drawText(g, s, t) {
  if (!s.text) return;
  let size = Math.round(U * 0.082);
  const heavy = weightOf(s.text, 800);
  g.font = heavy + " " + size + "px " + FONT;
  let rows = wrap(g, s.text, W * 0.84);
  while (rows.length > 4 && size > U * 0.05) { size -= 4; g.font = heavy + " " + size + "px " + FONT; rows = wrap(g, s.text, W * 0.84); }
  const lineH = size * 1.22;
  const cy = H * POS[s.textPosition] - ((rows.length - 1) * lineH) / 2;
  const kind = s.textAnimation, out = clamp((s.dur - t) / 260);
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
  if (rule > 0.01) {
    g.shadowColor = "transparent"; g.globalAlpha = rule; g.fillStyle = theme.accent;
    const rw = U * 0.14 * rule, ry = cy + (rows.length - 1) * lineH + lineH * 0.78;
    g.beginPath(); g.roundRect(W / 2 - rw / 2, ry, rw, Math.max(4, U * 0.008), U * 0.004); g.fill();
  }
  if (s.endCard) {
    // The end card: the logo above the words, the handle under them.
    const show = easeOut((t - 250) / 500) * out;
    g.shadowColor = "rgba(0, 0, 0, 0.45)"; g.shadowBlur = U * 0.02; g.globalAlpha = clamp(show);
    if (logo) { const h = U * 0.2, w = (logo.width / logo.height) * h; g.drawImage(logo, W / 2 - w / 2, cy - lineH / 2 - U * 0.06 - h, w, h); }
    if (BRAND.handle) {
      g.font = "700 " + Math.round(U * 0.05) + "px " + FONT; g.textAlign = "center"; g.fillStyle = theme.accent;
      g.fillText(BRAND.handle, W / 2, cy + (rows.length - 1) * lineH + lineH * 0.78 + U * 0.075);
    }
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
  if (img) {
    const m = motionAt(s.motion, p);
    const put = (scale, amount) => {
      const w = img.width * scale * (1 + (m.z - 1) * amount), h = img.height * scale * (1 + (m.z - 1) * amount);
      g.drawImage(img, W / 2 - w / 2 + m.x * W * amount, H / 2 - h / 2 + m.y * H * amount, w, h);
    };
    if (s.fit === "contain") {
      // The whole picture, over a soft enlarged copy of itself that fills the frame.
      g.save(); g.filter = "blur(" + Math.round(U * 0.045) + "px) brightness(0.55) saturate(1.2)";
      const c = Math.max(W / img.width, H / img.height) * 1.18;
      g.drawImage(img, W / 2 - (img.width * c) / 2, H / 2 - (img.height * c) / 2, img.width * c, img.height * c);
      g.restore();
      if (s.camera) putCamera(g, img, Math.min(W / img.width, H / img.height), cameraAt(s, p));
      else put(Math.min(W / img.width, H / img.height), 0.45);
    } else if (s.camera) putCamera(g, img, Math.max(W / img.width, H / img.height), cameraAt(s, p));
    else put(Math.max(W / img.width, H / img.height), 1);
    // Shade behind the words, so they read on any picture.
    const shade = (y0, y1, a) => { const gr = g.createLinearGradient(0, y0, 0, y1); gr.addColorStop(0, "rgba(0, 0, 0, " + a + ")"); gr.addColorStop(1, "rgba(0, 0, 0, 0)"); g.fillStyle = gr; g.fillRect(0, Math.min(y0, y1), W, Math.abs(y1 - y0)); };
    if (bare) { /* the cover shades for its own title */ }
    else if (s.text && s.textPosition === "top") shade(0, H * 0.48, 0.62);
    else if (s.text && s.textPosition === "middle") { g.fillStyle = "rgba(0, 0, 0, 0.34)"; g.fillRect(0, 0, W, H); }
    else if (s.text && s.textPosition === "bottom") shade(H, H * 0.5, 0.66);
    if (!bare && T.captions.style !== "none" && s.say) T.captions.position === "top" ? shade(0, H * 0.4, 0.4) : T.captions.position === "bottom" ? shade(H, H * 0.52, 0.5) : null;
  } else {
    // No picture: the theme's own colours, with slow lights so it is never still.
    const gr = g.createLinearGradient(0, 0, W * 0.4, H);
    gr.addColorStop(0, theme.background[0]); gr.addColorStop(1, theme.background[1]);
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    const at = (s.start + t) / 1000;
    for (const [fx, fy, r, a, sp] of [[0.2, 0.25, 0.75, 0.3, 0.21], [0.85, 0.6, 0.9, 0.22, 0.16], [0.4, 0.95, 0.7, 0.2, 0.27]]) {
      const x = W * (fx + 0.12 * Math.sin(at * sp * 2 + fx * 9)), y = H * (fy + 0.08 * Math.cos(at * sp * 1.6 + fy * 7));
      const glow = g.createRadialGradient(x, y, 0, x, y, W * r);
      glow.addColorStop(0, rgba(theme.accent, a)); glow.addColorStop(1, rgba(theme.accent, 0));
      g.fillStyle = glow; g.fillRect(0, 0, W, H);
    }
  }
  if (!bare) drawText(g, s, t);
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
  const maxW = W * 0.86;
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
  const x = m.position.endsWith("right") ? W - pad - w : pad, y = m.position.startsWith("bottom") ? (tall ? H * 0.88 : H - pad) - h : tall ? H * 0.09 : pad;
  ctx.globalAlpha = m.opacity;
  if (logo) ctx.drawImage(logo, x, y, lw, h);
  if (BRAND.handle) {
    ctx.textBaseline = "middle"; ctx.textAlign = "left"; ctx.shadowColor = "rgba(0, 0, 0, 0.65)"; ctx.shadowBlur = size * 0.45; ctx.shadowOffsetY = size * 0.05;
    ctx.fillStyle = "#ffffff"; ctx.fillText(BRAND.handle, x + lw + gap, y + h / 2);
  }
  ctx.restore();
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
  if (!s.endCard) drawMark();
  // The reel opens from black and closes to black.
  const edge = Math.min(clamp(at / 300), clamp((T.total - at) / 350));
  if (edge < 1) { ctx.fillStyle = "rgba(0, 0, 0, " + (1 - edge).toFixed(3) + ")"; ctx.fillRect(0, 0, W, H); }
  lookOverAll(i);
  return canvas.toDataURL("image/jpeg", 0.93);
};
await document.fonts.ready;
// Can this computer draw a script? A missing typeface draws every letter as the same empty box.
ctx.font = "700 100px " + FONT;
window.scriptOk = (a, b) => Math.abs(ctx.measureText(a).width - ctx.measureText(b).width) > 0.5 || Math.abs(ctx.measureText(a).width - ctx.measureText("\u0378").width) > 0.5;
// The serif and the Sanskrit typeface really loaded (true when the reel does not ask for them).
window.typeOk = () => !SERIF || (document.fonts.check('400 40px "Judson"') && document.fonts.check('400 40px "Tiro Devanagari Sanskrit"'));
window.ready = true;
