// The reel's rules in one place: what a reel file may say, how scenes are
// timed from the voice, how captions are cut, and what the reel is short of.
import { existsSync, statSync } from "node:fs";
import { resolve, extname, isAbsolute } from "node:path";

// A size is the frame's short side; a shape is its proportions (width : height).
export const SIZES = { hd: 1080, "2k": 1440 };
// A draft is a quick look before the real thing: half the size, half the frames.
export const DRAFT = { short: 540, fps: 15 };
export const SHAPES = {
  "9:16": { w: 9, h: 16, name: "vertical", for: "YouTube Shorts, Instagram Reels, TikTok" },
  "16:9": { w: 16, h: 9, name: "wide", for: "YouTube, websites, presentations" },
  "1:1": { w: 1, h: 1, name: "square", for: "feed posts on Instagram, LinkedIn, Facebook" },
  "4:5": { w: 4, h: 5, name: "portrait", for: "Instagram and Facebook feed (the tallest a feed shows)" },
  "5:4": { w: 5, h: 4, name: "landscape", for: "feed posts that should stay wider than tall" },
};
const SHAPE_WORDS = { vertical: "9:16", wide: "16:9", square: "1:1", portrait: "4:5", landscape: "5:4" };
export const shapeOf = (spec) => SHAPE_WORDS[String(spec.shape || "").toLowerCase()] || spec.shape || "9:16";
// The frame in pixels: even numbers, the short side set by the size.
export function frameOf(spec) {
  const shape = shapeOf(spec), s = SHAPES[shape], short = spec.draft ? DRAFT.short : SIZES[spec.size || "hd"];
  const even = (n) => Math.round(n / 2) * 2;
  const W = s.w <= s.h ? short : even((short * s.w) / s.h), H = s.w <= s.h ? even((short * s.h) / s.w) : short;
  return { W, H, shape, name: `${spec.draft ? "Draft" : (spec.size || "hd") === "2k" ? "2K" : "HD"} ${s.name} (${W} x ${H}, ${shape})` };
}
export const FPS = [24, 30, 60];
export const RANGES = ["sdr", "hdr"];
export const LANGUAGES = { en: "English", hi: "Hindi", hinglish: "Hinglish", te: "Telugu", ta: "Tamil", ml: "Malayalam", sa: "Sanskrit" };
// The script each language is written in, a letter of it to test the typefaces with, and the voice's own language.
// Hinglish is Hindi and English mixed, written in Roman letters and read by the Hindi voice.
export const SCRIPTS = {
  hi: { name: "Devanagari", test: /[\u0900-\u097f]/, sample: ["\u0915", "\u0907"] },
  sa: { name: "Devanagari", test: /[\u0900-\u097f]/, sample: ["\u0915", "\u0907"] },
  te: { name: "Telugu", test: /[\u0c00-\u0c7f]/, sample: ["\u0c15", "\u0c07"] },
  ta: { name: "Tamil", test: /[\u0b80-\u0bff]/, sample: ["\u0b95", "\u0b87"] },
  ml: { name: "Malayalam", test: /[\u0d00-\u0d7f]/, sample: ["\u0d15", "\u0d07"] },
};
// There is no free Sanskrit voice: the Hindi voice reads it, and the reel asks for a recording instead.
export const VOICE_LANGUAGE = { hinglish: "hi", sa: "hi" };
// The voice nobody chose: male, a little slower than speech, a little lower than the voice's own pitch.
// A named voice keeps its own pitch; "rate" and "pitch" in the reel file win over these.
export const VOICE_DEFAULT = { rate: 0.9, pitch: -6 };
export const RATE_RANGE = [0.5, 2], PITCH_RANGE = [-30, 30];
// Sounds the skill can make by itself, with no file.
// Sounds made on the computer: two long ambient ones, and short effects.
export const BUILT_IN_SOUNDS = ["bell", "drone", "whoosh", "pop", "click", "ding", "rise", "boom", "tick", "typing"];
// Transitions that move the picture, where "transitionSounds" puts a whoosh.
export const MOVING_TRANSITIONS = ["slide-left", "slide-right", "slide-up", "slide-down", "zoom", "wipe", "iris", "flash"];
const denoiseProblem = (v) => (v === undefined || typeof v === "boolean" || (typeof v === "number" && v >= 0.1 && v <= 1) ? null : "denoise is true (a moderate clean-up), false, or a strength from 0.1 to 1");
export const HOLD_MAX = 8;
export const CORNERS = ["top-left", "top-right", "bottom-left", "bottom-right"];
export const SPEED_RANGE = [0.25, 4];
// Motion graphics a scene may carry, each drawn in step with the scene's own clock.
export const CALLOUT_SHAPES = ["circle", "arrow", "box"];
export const ARROW_FROM = ["left", "right", "top", "bottom"];
export const CTA_KINDS = { follow: "Follow", subscribe: "Subscribe", like: "Like", share: "Share", save: "Save", comment: "Comment" };
export const ICONS = ["heart", "star", "check", "cross", "fire", "bulb", "bolt", "clock", "pin", "bell", "thumb", "sparkle", "up", "down", "question", "exclaim"];
export const SPLIT_LAYOUTS = ["stack", "side", "pip"];
export const GRAPHICS = { callouts: "callout", lowerThird: "lower third", step: "step number", stat: "counting number", quote: "quote card", cta: "call to action", icons: "icon", split: "split screen", chart: "chart", diagram: "diagram", code: "code card" };
export const CHART_TYPES = ["bar", "line"];
export const DIAGRAM_LAYOUTS = ["row", "column"];
// A card fills the middle of the frame: one a scene.
const CARDS = ["stat", "quote", "chart", "diagram", "code"];
// Where the apps draw their own buttons and words over a vertical video, as shares of the
// frame. The apps publish no figures for ordinary posts; these are the margins most
// published measurements agree on (about 130 px at the top, 320 px at the bottom and
// 120 px beside the buttons, on a 1080 x 1920 frame). Meta's figures for adverts are wider.
export const SAFE_ZONES = { top: 0.07, bottom: 0.17, left: 0.05, right: 0.11, rightFrom: 0.5 };
// What a brand file may set for every reel of a channel. A reel file's own value wins.
export const BRAND_KEYS = ["theme", "captions", "look", "effects", "type", "voice", "rate", "pitch", "language", "music", "hold", "speakers", "logo", "handle", "watermark", "endCard", "size", "shape", "shapes", "fps", "progress", "pronounce", "respell", "offline", "opener", "safeZones"];
export function withBrand(spec, brand) {
  const out = { ...spec };
  const plain = (v) => v && typeof v === "object" && !Array.isArray(v);
  for (const [k, v] of Object.entries(brand || {})) {
    if (!BRAND_KEYS.includes(k)) continue;
    if (out[k] === undefined) out[k] = v;
    else if (plain(v) && plain(out[k])) out[k] = { ...v, ...out[k] };
  }
  return out;
}
// "*word*" in what is said or shown stresses it: the word takes the accent colour.
// Returns the words without the marks, and which words (counted across spaces) were marked.
export function stressOf(str) {
  const marks = [];
  let on = false, n = 0;
  const clean = String(str || "").split("\n").map((line) => line.split(/(\s+)/).map((tok) => {
    if (!tok.trim()) return tok;
    let t = tok;
    if (t.startsWith("*") && t.length > 1) { on = true; t = t.slice(1); }
    const closes = /\*[.,;:!?।॥"')]*$/.test(t);
    if (closes) t = t.replace(/\*([.,;:!?।॥"')]*)$/, "$1");
    if (on) marks.push(n);
    if (closes) on = false;
    n++;
    return t;
  }).join("")).join("\n");
  return { clean, marks };
}
// Which word of what is said a graphic waits for ("on": "summit"): the first word that
// matches once capitals and the punctuation around it are set aside. -1 when it is not said.
const bare = (w) => String(w).toLowerCase().replace(/^[^\p{L}\p{N}\p{M}]+|[^\p{L}\p{N}\p{M}]+$/gu, "");
export const wordIndex = (say, word) => (bare(word) ? stressOf(say).clean.trim().split(/\s+/).findIndex((w) => bare(w) === bare(word)) : -1);
// Readies a checked reel file for making: stress marks are taken out of the words, and
// the brand's end card becomes the last scene.
export function prepare(spec) {
  for (const s of spec.scenes) {
    if (s.say) { const r = stressOf(s.say); s.say = r.clean; s.sayStress = r.marks; }
    if (s.text) { const r = stressOf(s.text); s.text = r.clean; s.textStress = r.marks; }
  }
  if (spec.cover?.text) { const r = stressOf(spec.cover.text); spec.cover = { ...spec.cover, text: r.clean, stress: r.marks }; }
  if (spec.endCard && !spec.scenes.some((s) => s.endCard)) spec.scenes.push({ id: "end-card", text: spec.endCard.text || "Follow for more", textPosition: "middle", seconds: spec.endCard.seconds || (spec.endCard.cta ? 3.4 : 2.8), endCard: true, ...(spec.endCard.cta ? { cta: spec.endCard.cta } : {}), ...(spec.endCard.transition ? { transition: spec.endCard.transition } : {}) });
  // The opener: the channel's logo and name, animated, before the first scene.
  if (spec.opener && !spec.scenes.some((s) => s.opener)) spec.scenes.unshift({ id: "opener", opener: true, openerText: (spec.opener === true ? "" : spec.opener.text) || "", seconds: (spec.opener === true ? 0 : spec.opener.seconds) || 1.6 });
  return spec;
}
const INDIC = /[\u0900-\u097f\u0b80-\u0bff\u0c00-\u0c7f\u0d00-\u0d7f]/;
export const MOTIONS = ["zoom-in", "zoom-out", "pan-left", "pan-right", "pan-up", "pan-down", "drift", "none"];
export const TRANSITIONS = ["cut", "fade", "dissolve", "slide-left", "slide-right", "slide-up", "slide-down", "zoom", "blur", "wipe", "iris", "flash"];
// A look is a set of defaults that go together: type, colours, caption style, how scenes
// arrive and the background behind words; "effects", "theme" and "captions" in the reel
// file change any part of it.
const NONE = { glow: 0, vignette: 0, grain: 0, grade: "none", particles: "none", backdrop: "lights" };
export const LOOKS = {
  plain: { effects: { ...NONE }, type: "sans", transition: "fade", textAnimation: "rise", hold: 0, about: "the default: soft lights behind words, karaoke captions" },
  cinematic: { effects: { ...NONE, glow: 0.6, vignette: 0.6, grain: 0.4, grade: "warm", particles: "dust" }, type: "serif", transition: "dissolve", textAnimation: "fade", hold: 0.5, about: "glow, grain, a warm grade, dust, serif type, slow dissolves" },
  clean: { effects: { ...NONE, backdrop: "grid" }, theme: { background: ["#0b1220", "#16233b"], text: "#ffffff", accent: "#4cc9f0" }, captions: "bar", type: "sans", transition: "fade", textAnimation: "rise", hold: 0, about: "clean and professional: navy, a cool blue accent, a quiet grid, bar captions" },
  flat: { effects: { ...NONE, backdrop: "shapes" }, theme: { background: ["#1d3557", "#1d3557"], text: "#ffffff", accent: "#ffb703" }, captions: "box", type: "sans", transition: "slide-left", textAnimation: "pop", hold: 0, about: "flat motion graphics: solid colour, drifting shapes, words that pop, slides" },
  bold: { effects: { ...NONE, vignette: 0.65 }, theme: { background: ["#111111", "#2b0a3d"], text: "#ffffff", accent: "#ff3d71" }, captions: "pop", type: "sans", transition: "zoom", textAnimation: "pop", hold: 0, about: "loud and fast: one word at a time, zooms, a hot pink accent" },
  documentary: { effects: { ...NONE, vignette: 0.4, grain: 0.25, grade: "cool" }, theme: { background: ["#1a1a1a", "#2a2622"], text: "#ffffff", accent: "#e9c46a" }, captions: "minimal", type: "serif", transition: "dissolve", textAnimation: "fade", hold: 0.3, about: "calm and factual: a cool grade, light grain, small captions, dissolves" },
  vintage: { effects: { ...NONE, glow: 0.3, vignette: 0.6, grain: 0.6, grade: "gold", particles: "dust" }, theme: { background: ["#2b2118", "#4a3423"], text: "#fff4e0", accent: "#d4a373" }, captions: "typewriter", type: "serif", transition: "dissolve", textAnimation: "type", hold: 0.3, about: "old film: heavy grain, a gold grade, dust, typed words" },
};
export const BACKDROPS = ["lights", "grid", "shapes"];
export const GRADES = ["none", "warm", "gold", "cool"];
export const PARTICLES = ["none", "dust", "petals"];
export const TYPES = ["sans", "serif"];
// Where a camera move may start or end, by name. x and y are shares of the picture; zoom 1 shows it as "fit" places it.
export const CAMERA_PLACES = {
  whole: { x: 0.5, y: 0.5, zoom: 1 }, center: { x: 0.5, y: 0.5, zoom: 1.6 }, top: { x: 0.5, y: 0.25, zoom: 1.6 }, bottom: { x: 0.5, y: 0.75, zoom: 1.6 },
  left: { x: 0.25, y: 0.5, zoom: 1.6 }, right: { x: 0.75, y: 0.5, zoom: 1.6 },
};
export const cameraPoint = (v) => (typeof v === "string" ? CAMERA_PLACES[v] : v && typeof v === "object" ? { x: v.x ?? 0.5, y: v.y ?? 0.5, zoom: v.zoom ?? 1 } : null);
const cameraProblem = (v) => {
  if (typeof v === "string") return CAMERA_PLACES[v] ? null : `"${v}" is not one of: ${Object.keys(CAMERA_PLACES).join(", ")}`;
  if (!v || typeof v !== "object") return "say where, as a name or as { x, y, zoom }";
  for (const k of ["x", "y"]) if (v[k] !== undefined && !(typeof v[k] === "number" && v[k] >= 0 && v[k] <= 1)) return `${k} is a share of the picture, from 0 to 1`;
  if (v.zoom !== undefined && !(typeof v.zoom === "number" && v.zoom >= 1 && v.zoom <= 4)) return "zoom is from 1 (the whole view) to 4";
  return null;
};
export const lookOf = (spec) => {
  const base = LOOKS[spec.look || "plain"] || LOOKS.plain;
  return { ...base, name: LOOKS[spec.look] ? spec.look : "plain", type: spec.type || base.type, effects: { ...base.effects, ...(spec.effects || {}) } };
};
export const TEXT_ANIMATIONS = ["rise", "pop", "type", "fade", "none"];
export const FITS = ["cover", "contain"];
export const POSITIONS = ["top", "middle", "bottom"];
// chars: the most characters one caption shows at a time. words: the most words.
export const CAPTION_STYLES = {
  karaoke: { name: "Karaoke", about: "bold lines, the spoken word turns the accent colour", chars: 22, words: 4 },
  pop: { name: "Pop", about: "one big word at a time, bouncing in", chars: 14, words: 1 },
  box: { name: "Box", about: "bold lines, a coloured box jumps to the spoken word", chars: 24, words: 4 },
  bar: { name: "Bar", about: "a dark rounded bar, spoken words brighten", chars: 30, words: 6 },
  outline: { name: "Outline", about: "white words with a black edge, a line at a time", chars: 28, words: 6 },
  typewriter: { name: "Typewriter", about: "words appear as they are spoken", chars: 28, words: 6 },
  marker: { name: "Marker", about: "dark words on a strip of the accent colour", chars: 26, words: 5 },
  minimal: { name: "Minimal", about: "small quiet subtitles", chars: 38, words: 8 },
  none: { name: "None", about: "no captions on the picture (an .srt file is still written)", chars: 38, words: 8 },
};
export const IMAGE_TYPES = [".jpg", ".jpeg", ".png", ".webp", ".bmp", ".gif", ".tif", ".tiff", ".heic", ".avif"];
export const VIDEO_TYPES = [".mp4", ".mov", ".m4v", ".webm", ".mkv", ".avi", ".ogv"];
export const AUDIO_TYPES = [".mp3", ".m4a", ".wav", ".aac", ".ogg", ".flac"];

export const LEAD_MS = 380; // a scene is on screen this long before its voice starts
export const TAIL_MS = 420; // and this long after it ends
export const TRANSITION_MS = 480;
export const DISSOLVE_MS = 1200; // a dissolve is slow by nature
export const TRANSITION_RANGE = [0.2, 3]; // seconds a scene may ask for
export const SILENT_MS = 2600; // a scene with nothing said
export const STILL_MAX_MS = 6500; // one still picture held longer than this drags
export const LIMITS = { shorts: 180, reels: 90 }; // seconds

const words = (s) => String(s || "").trim().split(/\s+/).filter(Boolean);
export const letters = (s) => [...String(s || "")].length;
export const kindOf = (file) => (IMAGE_TYPES.includes(extname(file).toLowerCase()) ? "image" : VIDEO_TYPES.includes(extname(file).toLowerCase()) ? "video" : null);
export const mediaPath = (file, base) => (isAbsolute(file) ? file : resolve(base, file));

// Everything wrong with a reel file, in the person's words. Empty when it is ready.
// "pending": true lets a picture that is still to be made from its prompt be missing.
export function specProblems(spec, base, { pending = false } = {}) {
  const out = [];
  const one = (label, value, list) => {
    if (value !== undefined && !list.includes(value)) out.push(`${label}: "${value}" is not one of: ${list.join(", ")}`);
  };
  one("size", spec.size, Object.keys(SIZES));
  if (spec.shape !== undefined && !SHAPES[shapeOf(spec)]) out.push(`shape: "${spec.shape}" is not one of: ${Object.keys(SHAPES).join(", ")} (or ${Object.keys(SHAPE_WORDS).join(", ")})`);
  one("fps", spec.fps, FPS);
  one("range", spec.range, RANGES);
  one("language", spec.language, Object.keys(LANGUAGES));
  one("captions.style", spec.captions?.style, Object.keys(CAPTION_STYLES));
  one("captions.position", spec.captions?.position, POSITIONS);
  one("look", spec.look, Object.keys(LOOKS));
  one("type", spec.type, TYPES);
  const share = (v) => typeof v === "number" && v >= 0 && v <= 1;
  // When a graphic arrives: "at" seconds into its scene, or "on" a word as it is spoken.
  const whenProblem = (tag, x, s) => {
    if (x.at !== undefined && !(typeof x.at === "number" && x.at >= 0)) out.push(`${tag}: "at" is seconds into the scene`);
    if (x.on !== undefined) {
      if (typeof x.on !== "string" || !x.on.trim()) out.push(`${tag}: "on" is a word from the scene's "say"; the graphic arrives as that word is spoken`);
      else if (s?.speech) { /* the words are known only once the clip is heard: make.mjs checks then */ } else if (!s || !s.say || wordIndex(s.say, x.on) < 0) out.push(`${tag}: "on": "${x.on}" is not a word in this scene's "say"`);
      if (x.at !== undefined) out.push(`${tag}: give "at" (seconds) or "on" (a spoken word), not both`);
    }
    if (x.seconds !== undefined && !(typeof x.seconds === "number" && x.seconds >= 0.6 && x.seconds <= 30)) out.push(`${tag}: seconds is how long it stays, from 0.6 to 30`);
  };
  const ctaProblem = (tag, c, s) => {
    const kinds = Object.keys(CTA_KINDS);
    if (typeof c === "string") return one(tag, c, kinds);
    if (!c || typeof c !== "object") return out.push(`${tag}: one of ${kinds.join(", ")}, or { "kind": "follow", "text": "Follow" }`);
    if (!kinds.includes(c.kind)) out.push(`${tag}.kind: "${c.kind}" is not one of: ${kinds.join(", ")}`);
    if (c.text !== undefined && (typeof c.text !== "string" || !c.text.trim() || letters(c.text) > 24)) out.push(`${tag}.text is the word on the button, 24 characters at most`);
    whenProblem(tag, c, s);
  };
  const fileProblem = (label, value, types, what) => {
    if (typeof value !== "string" || /^[a-z]+:\/\//i.test(value)) return out.push(`${label} is ${what} on this computer, not a web address`);
    const file = mediaPath(value, base);
    if (!existsSync(file) || !statSync(file).isFile()) out.push(`${label}: file not found: ${value}`);
    else if (!types.includes(extname(file).toLowerCase())) out.push(`${label}: ${value} is not ${what} (${types.join(" ")})`);
  };
  if (spec.logo !== undefined) fileProblem("logo", spec.logo, IMAGE_TYPES, "a picture");
  if (spec.handle !== undefined && (typeof spec.handle !== "string" || !spec.handle.trim() || letters(spec.handle) > 40)) out.push('handle is your channel\'s name as it should show, such as "@yourchannel" (40 characters at most)');
  if (spec.watermark !== undefined && spec.watermark !== false) {
    const w = spec.watermark;
    if (!w || typeof w !== "object") out.push('watermark: write it as { "position": "top-left", "opacity": 0.85 }, or false for none');
    else { one("watermark.position", w.position, CORNERS); if (w.opacity !== undefined && !(typeof w.opacity === "number" && w.opacity >= 0.1 && w.opacity <= 1)) out.push("watermark.opacity is from 0.1 to 1"); }
    if (!spec.logo && !spec.handle) out.push('watermark needs a "logo" or a "handle" to show');
  }
  if (spec.endCard !== undefined && spec.endCard !== false) {
    const e = spec.endCard;
    if (!e || typeof e !== "object") out.push('endCard: write it as { "text": "Follow for more", "seconds": 3 }, or false for none');
    else {
      if (e.text !== undefined && (typeof e.text !== "string" || e.text.split("\n").length > 3 || e.text.split("\n").some((l) => letters(l) > 40))) out.push("endCard.text: 3 lines at most, each under 40 characters");
      if (e.seconds !== undefined && !(typeof e.seconds === "number" && e.seconds >= 1.5 && e.seconds <= 8)) out.push("endCard.seconds is from 1.5 to 8");
      one("endCard.transition", e.transition, TRANSITIONS);
      if (e.cta !== undefined) ctaProblem("endCard.cta", e.cta, null);
    }
  }
  if (spec.opener !== undefined && spec.opener !== false) {
    const o = spec.opener;
    if (o !== true && (!o || typeof o !== "object")) out.push('opener: true, or { "seconds": 1.6, "text": "Quiet Mornings" }, or false for none');
    else if (o !== true) {
      if (o.seconds !== undefined && !(typeof o.seconds === "number" && o.seconds >= 1 && o.seconds <= 4)) out.push("opener.seconds is from 1 to 4: a viewer decides in two seconds, so keep it short");
      if (o.text !== undefined && (typeof o.text !== "string" || letters(o.text) > 30)) out.push("opener.text is your channel's name or line, 30 characters at most");
    }
    if (!spec.logo && !spec.handle && !(o && o.text)) out.push('opener needs something to show: a "logo", a "handle", or its own "text"');
  }
  if (spec.safeZones !== undefined && typeof spec.safeZones !== "boolean") out.push("safeZones is true (the default: check that nothing sits under the apps' own buttons) or false");
  if (spec.cover !== undefined) {
    const c = spec.cover;
    if (!c || typeof c !== "object" || typeof c.text !== "string" || !c.text.trim()) out.push('cover: write it as { "text": "3 habits for calmer mornings", "scene": "hook" }');
    else {
      if (c.text.split("\n").length > 4 || c.text.split("\n").some((l) => letters(l) > 32)) out.push("cover.text: 4 lines at most, each under 32 characters, so it reads on a small picture");
      if (c.scene !== undefined && !(Array.isArray(spec.scenes) && spec.scenes.some((s) => s.id === c.scene))) out.push(`cover.scene: "${c.scene}" is not a scene's id`);
      if (c.at !== undefined && !(typeof c.at === "number" && c.at >= 0)) out.push("cover.at is seconds into the cover's scene");
      one("cover.textPosition", c.textPosition, POSITIONS);
    }
  }
  if (spec.shapes !== undefined && !(Array.isArray(spec.shapes) && spec.shapes.length && spec.shapes.every((x) => SHAPES[shapeOf({ shape: x })]))) out.push(`shapes: a list of shapes to make in one go, from: ${Object.keys(SHAPES).join(", ")}`);
  if (spec.rate !== undefined && !(typeof spec.rate === "number" && spec.rate >= RATE_RANGE[0] && spec.rate <= RATE_RANGE[1])) out.push(`rate: the voice's speed, a number from ${RATE_RANGE[0]} to ${RATE_RANGE[1]} (1 is the voice's own speed; the default is ${VOICE_DEFAULT.rate})`);
  if (spec.pitch !== undefined && !(typeof spec.pitch === "number" && spec.pitch >= PITCH_RANGE[0] && spec.pitch <= PITCH_RANGE[1])) out.push(`pitch: how much lower or higher the voice sits, in Hz, from ${PITCH_RANGE[0]} to ${PITCH_RANGE[1]} (0 is the voice's own pitch; lower numbers are deeper)`);
  if (spec.speakers !== undefined) {
    const ok = spec.speakers && typeof spec.speakers === "object" && !Array.isArray(spec.speakers) && Object.entries(spec.speakers).every(([k, v]) => /^[a-z0-9-]+$/.test(k) && ((typeof v === "string" && v.trim()) || (v && typeof v === "object" && typeof v.voice === "string" && (v.rate === undefined || (typeof v.rate === "number" && v.rate >= 0.5 && v.rate <= 2)) && (v.pitch === undefined || (typeof v.pitch === "number" && v.pitch >= PITCH_RANGE[0] && v.pitch <= PITCH_RANGE[1])))));
    if (!ok) out.push('speakers: a name in small letters for each voice: { "guide": "en-US-GuyNeural", "friend": { "voice": "en-US-AriaNeural", "rate": 1.05 } }');
  }
  if (spec.music && spec.music.beat !== undefined && typeof spec.music.beat !== "boolean") out.push("music.beat is true (scene changes land on the music's beat) or false");
  if (spec.effects !== undefined) {
    const e = spec.effects;
    if (!e || typeof e !== "object" || Array.isArray(e)) out.push('effects: write it as { "glow": 0.6, "vignette": 0.6, "grain": 0.4, "grade": "warm", "particles": "dust" }');
    else {
      for (const k of Object.keys(e)) if (!["glow", "vignette", "grain", "grade", "particles", "backdrop"].includes(k)) out.push(`effects: "${k}" is not one of: glow, vignette, grain, grade, particles, backdrop`);
      for (const k of ["glow", "vignette", "grain"]) if (e[k] !== undefined && !(typeof e[k] === "number" && e[k] >= 0 && e[k] <= 1)) out.push(`effects.${k} is a number from 0 (off) to 1 (strongest)`);
      one("effects.grade", e.grade, GRADES);
      one("effects.particles", e.particles, PARTICLES);
      one("effects.backdrop", e.backdrop, BACKDROPS);
    }
  }
  if (!Array.isArray(spec.scenes) || !spec.scenes.length) return [...out, "scenes: a reel needs at least one scene"];
  const ids = new Set();
  const language = spec.language || "en", script = SCRIPTS[language];
  spec.scenes.forEach((s, i) => {
    const name = `scene ${i + 1}${s.id ? ` ("${s.id}")` : ""}`;
    if (!s.id || !/^[a-z0-9][a-z0-9-]*$/.test(s.id)) out.push(`${name}: give it an "id" of small letters, digits and dashes`);
    else if (ids.has(s.id)) out.push(`${name}: the id is used twice`);
    ids.add(s.id);
    if (!s.say && !s.text && !s.voice && !s.speech && !CARDS.some((k) => s[k])) out.push(`${name}: it has nothing to say ("say") and nothing to show ("text", "stat", "quote", "chart", "diagram" or "code")`);
    if (denoiseProblem(s.denoise)) out.push(`${name}: ${denoiseProblem(s.denoise)}`);
    else if (s.denoise !== undefined && s.voice === undefined && !s.speech && !s.clipSound) out.push(`${name}: denoise cleans a recording's sound; this scene has no recording ("voice") and keeps no clip sound ("clipSound" or "speech")`);
    if (s.voice !== undefined) {
      // The person's own recording for this scene. Its words ("say") are only for the captions, in any script.
      if (typeof s.voice !== "string" || /^[a-z]+:\/\//i.test(s.voice)) out.push(`${name}: voice is a recording on this computer, such as "voice/verse.m4a"`);
      else {
        const file = mediaPath(s.voice, base);
        if (!existsSync(file) || !statSync(file).isFile()) out.push(`${name}: voice recording not found: ${s.voice}`);
        else if (!AUDIO_TYPES.includes(extname(file).toLowerCase())) out.push(`${name}: ${s.voice} is not a sound file (${AUDIO_TYPES.join(" ")})`);
      }
      if (s.lineStarts !== undefined) {
        const lines = String(s.say || "").split("\n").filter((l) => l.trim()).length;
        if (!Array.isArray(s.lineStarts) || !s.lineStarts.every((n, k) => typeof n === "number" && n >= 0 && (k === 0 || n > s.lineStarts[k - 1]))) out.push(`${name}: lineStarts are the seconds into the recording at which each line of "say" starts, rising: [0, 2.4, 5.1]`);
        else if (s.lineStarts.length !== lines) out.push(`${name}: lineStarts has ${s.lineStarts.length} times but "say" has ${lines} line${lines === 1 ? "" : "s"} (separate lines with \\n)`);
      }
    } else if (s.lineStarts !== undefined) out.push(`${name}: lineStarts times the captions of your own recording; it needs "voice"`);
    if (s.endCard) { /* made from the brand's end card */ }
    else if (s.id === "end-card" && spec.endCard) out.push(`${name}: the id "end-card" is taken by the end card`);
    if (s.id === "opener" && spec.opener && !s.opener) out.push(`${name}: the id "opener" is taken by the opener`);
    // Motion graphics.
    const textAt = s.text ? s.textPosition || "top" : null, capMiddle = spec.captions?.position === "middle" && (spec.captions?.style || "karaoke") !== "none" && (s.say || s.voice || s.speech);
    if (s.callouts !== undefined) {
      if (!Array.isArray(s.callouts) || !s.callouts.length || s.callouts.length > 4) out.push(`${name}: callouts is a list of 1 to 4: [{ "shape": "circle", "x": 0.6, "y": 0.4, "label": "The summit" }]`);
      else s.callouts.forEach((c, k) => {
        const tag = `${name} callout ${k + 1}`;
        if (!c || typeof c !== "object") return out.push(`${tag}: write it as { "shape": "circle", "x": 0.6, "y": 0.4 }`);
        one(`${tag} shape`, c.shape ?? "missing", CALLOUT_SHAPES);
        if (!share(c.x) || !share(c.y)) out.push(`${tag}: x and y say where on the picture it points, as shares from 0 to 1 (0.5, 0.5 is the middle)`);
        if (c.size !== undefined && !(typeof c.size === "number" && c.size >= 0.04 && c.size <= 0.9)) out.push(`${tag}: size is a share of the picture's width, from 0.04 to 0.9`);
        for (const d of ["w", "h"]) if (c[d] !== undefined && !(c.shape === "box" && typeof c[d] === "number" && c[d] >= 0.04 && c[d] <= 1)) out.push(`${tag}: ${d} is a box's ${d === "w" ? "width" : "height"}, a share of the picture from 0.04 to 1`);
        if (c.from !== undefined && (c.shape !== "arrow" || !ARROW_FROM.includes(c.from))) out.push(`${tag}: from is the side an arrow comes from: ${ARROW_FROM.join(", ")}`);
        if (c.label !== undefined && (typeof c.label !== "string" || letters(c.label) > 30)) out.push(`${tag}: label is a few words, 30 characters at most`);
        whenProblem(tag, c, s);
      });
      if (s.split && (s.split.layout || "stack") !== "pip") out.push(`${name}: callouts point at one picture; a scene split in two has none (a small picture in a corner, "layout": "pip", may have them)`);
    }
    if (s.lowerThird !== undefined) {
      const l = s.lowerThird;
      if (!l || typeof l !== "object" || typeof l.title !== "string" || !l.title.trim() || letters(l.title) > 32) out.push(`${name}: lowerThird is a name strap: { "title": "Asha Rao", "subtitle": "Mountain guide" }, the title 32 characters at most`);
      else { if (l.subtitle !== undefined && (typeof l.subtitle !== "string" || letters(l.subtitle) > 40)) out.push(`${name}: lowerThird.subtitle is 40 characters at most`); whenProblem(`${name} lowerThird`, l, s); }
      if (textAt === "bottom") out.push(`${name}: a lower third sits where the words on screen are ("textPosition": "bottom"); move the words up`);
    }
    if (s.step !== undefined) {
      const st = typeof s.step === "number" ? { n: s.step } : s.step;
      const whole = (v) => Number.isInteger(v) && v >= 1;
      if (!st || typeof st !== "object" || !whole(st.n) || st.n > 99) out.push(`${name}: step is the step's number, 1 to 99, or { "n": 2, "of": 5 }`);
      else if (st.of !== undefined && !(whole(st.of) && st.of >= st.n && st.of <= 12)) out.push(`${name}: step.of is how many steps there are, from the step's own number up to 12`);
    }
    if (s.stat !== undefined) {
      const st = s.stat, num = (v) => typeof v === "number" && Number.isFinite(v);
      if (!st || typeof st !== "object" || !num(st.value)) out.push(`${name}: stat is a number that counts up: { "value": 72, "suffix": "%", "label": "skip breakfast" }`);
      else {
        if (st.from !== undefined && !num(st.from)) out.push(`${name}: stat.from is the number it counts from (0 when left out)`);
        for (const k of ["prefix", "suffix"]) if (st[k] !== undefined && (typeof st[k] !== "string" || letters(st[k]) > 6)) out.push(`${name}: stat.${k} is a sign or unit beside the number, 6 characters at most`);
        if (st.decimals !== undefined && !(Number.isInteger(st.decimals) && st.decimals >= 0 && st.decimals <= 3)) out.push(`${name}: stat.decimals is 0 to 3`);
        if (st.label !== undefined && (typeof st.label !== "string" || letters(st.label) > 60)) out.push(`${name}: stat.label says what the number is, in 60 characters at most`);
        if (st.of !== undefined && !(num(st.of) && st.of > 0)) out.push(`${name}: stat.of is what the number is out of (100 for a percentage); a bar then fills to that share`);
      }
    }
    if (s.quote !== undefined) {
      const q = s.quote;
      if (!q || typeof q !== "object" || typeof q.text !== "string" || !q.text.trim() || letters(q.text) > 220) out.push(`${name}: quote is { "text": "...", "by": "Seneca" }, the words 220 characters at most`);
      else if (q.by !== undefined && (typeof q.by !== "string" || letters(q.by) > 40)) out.push(`${name}: quote.by is who said it, 40 characters at most`);
    }
    if (s.chart !== undefined) {
      const c = s.chart, num = (v) => typeof v === "number" && Number.isFinite(v);
      const list = c && typeof c === "object" ? c.values : null, kind = c?.type || "bar", most = kind === "line" ? 12 : 8;
      if (!c || typeof c !== "object" || !Array.isArray(list)) out.push(`${name}: chart is { "type": "bar", "values": [{ "label": "Mon", "value": 3 }, { "label": "Tue", "value": 5 }] }`);
      else {
        if (!CHART_TYPES.includes(kind)) out.push(`${name}: chart.type is "bar" or "line"`);
        if (CHART_TYPES.includes(kind) && (list.length < 2 || list.length > most)) out.push(`${name}: a ${kind} chart shows 2 to ${most} values`);
        list.forEach((v, k) => { if (!v || typeof v !== "object" || !num(v.value) || typeof v.label !== "string" || !v.label.trim() || letters(v.label) > 14) out.push(`${name}: chart value ${k + 1} is { "label": "Mon", "value": 3 }, the label 14 characters at most`); });
        if (list.some((v) => num(v?.value) && v.value < 0)) out.push(`${name}: a chart here draws values of 0 and above`);
        for (const k of ["prefix", "suffix"]) if (c[k] !== undefined && (typeof c[k] !== "string" || letters(c[k]) > 6)) out.push(`${name}: chart.${k} is a sign or unit beside each value, 6 characters at most`);
        if (c.decimals !== undefined && !(Number.isInteger(c.decimals) && c.decimals >= 0 && c.decimals <= 2)) out.push(`${name}: chart.decimals is 0 to 2`);
        if (c.title !== undefined && (typeof c.title !== "string" || letters(c.title) > 60)) out.push(`${name}: chart.title says what is measured, 60 characters at most`);
        if (c.highlight !== undefined && !list.some((v) => v?.label === c.highlight)) out.push(`${name}: chart.highlight is the label of one value, which then takes the accent colour`);
      }
    }
    if (s.diagram !== undefined) {
      const d = s.diagram;
      if (!d || typeof d !== "object" || !Array.isArray(d.steps) || d.steps.length < 2 || d.steps.length > 5 || !d.steps.every((x) => typeof x === "string" && x.trim() && letters(x) <= 28)) out.push(`${name}: diagram is { "steps": ["Idea", "Script", "Voice", "Reel"] }: 2 to 5 boxes, 28 characters each at most, joined by arrows in order`);
      else {
        if (d.layout !== undefined && !DIAGRAM_LAYOUTS.includes(d.layout)) out.push(`${name}: diagram.layout is "row" (side by side) or "column" (one under another); left out, it follows the frame's shape`);
        if (d.title !== undefined && (typeof d.title !== "string" || letters(d.title) > 60)) out.push(`${name}: diagram.title is 60 characters at most`);
        if (d.loop !== undefined && typeof d.loop !== "boolean") out.push(`${name}: diagram.loop is true when the last box leads back to the first`);
      }
    }
    if (s.code !== undefined) {
      const c = s.code, lines = typeof c?.text === "string" ? c.text.replace(/\s+$/, "").split("\n") : null;
      if (!c || typeof c !== "object" || !lines || !c.text.trim()) out.push(`${name}: code is { "text": "let total = 0;\\nfor (const x of list) total += x;", "highlight": [2] }`);
      else {
        if (lines.length > 14) out.push(`${name}: code shows 14 lines at most (it has ${lines.length}); show the part that matters`);
        const long = lines.findIndex((l) => l.replace(/\t/g, "  ").length > 48);
        if (long >= 0) out.push(`${name}: code line ${long + 1} is ${lines[long].length} characters; 48 at most, or it is too small to read on a phone`);
        if (c.highlight !== undefined && !(Array.isArray(c.highlight) && c.highlight.every((n) => Number.isInteger(n) && n >= 1 && n <= lines.length))) out.push(`${name}: code.highlight lists line numbers from 1 to ${lines.length}`);
        if (c.language !== undefined && (typeof c.language !== "string" || letters(c.language) > 16)) out.push(`${name}: code.language is a short label shown on the card, such as "Python"`);
      }
    }
    const cards = CARDS.filter((k) => s[k] !== undefined);
    if (cards.length) {
      const what = { stat: "stat", quote: "quote", chart: "chart", diagram: "diagram", code: "code card" }[cards[0]];
      if (cards.length > 1) out.push(`${name}: a scene shows one of ${cards.join(", ")}, not ${cards.length === 2 ? "both" : "several"}`);
      if (textAt === "middle") out.push(`${name}: a ${what} sits in the middle of the frame, where this scene's words are; move the words ("textPosition": "top")`);
      if (capMiddle) out.push(`${name}: a ${what} sits in the middle of the frame, where the captions are; move the captions`);
      if ((s.lowerThird !== undefined || s.cta !== undefined) && !s.endCard) out.push(`${name}: a ${what} fills the frame; give the ${s.lowerThird !== undefined ? "lower third" : "call to action"} a scene of its own`);
    }
    if (s.cta !== undefined && !s.endCard) {
      ctaProblem(`${name} cta`, s.cta, s);
      if (textAt === "bottom") out.push(`${name}: the call to action sits where the words on screen are ("textPosition": "bottom"); move the words up`);
      if (s.lowerThird !== undefined) out.push(`${name}: a lower third and a call to action share one place; give each its own scene`);
    }
    if (s.icons !== undefined) {
      if (!Array.isArray(s.icons) || !s.icons.length || s.icons.length > 5) out.push(`${name}: icons is a list of 1 to 5: [{ "icon": "heart", "on": "love" }]`);
      else s.icons.forEach((c, k) => {
        const tag = `${name} icon ${k + 1}`;
        if (!c || typeof c !== "object") return out.push(`${tag}: write it as { "icon": "star" } or { "emoji": "🔥" }`);
        if ((c.icon === undefined) === (c.emoji === undefined)) out.push(`${tag}: give "icon" (${ICONS.join(", ")}) or "emoji", one of them`);
        if (c.icon !== undefined) one(`${tag} icon`, c.icon, ICONS);
        if (c.emoji !== undefined && (typeof c.emoji !== "string" || !c.emoji.trim() || c.emoji.length > 14 || /[\p{L}\p{N}]/u.test(c.emoji.replace(/[0-9#*]\uFE0F?\u20E3/gu, "")))) out.push(`${tag}: emoji is one emoji`);
        if ((c.x === undefined) !== (c.y === undefined) || (c.x !== undefined && (!share(c.x) || !share(c.y)))) out.push(`${tag}: x and y place it on the frame, as shares from 0 to 1; leave both out and it finds a free spot`);
        if (c.size !== undefined && !(typeof c.size === "number" && c.size >= 0.05 && c.size <= 0.4)) out.push(`${tag}: size is a share of the frame's short side, from 0.05 to 0.4`);
        if (c.color !== undefined && (c.emoji !== undefined || !(c.color === "accent" || /^#[0-9a-f]{6}$/i.test(c.color)))) out.push(`${tag}: color is "accent" or a hex colour such as "#ff3b5c" (an emoji keeps its own colours)`);
        whenProblem(tag, c, s);
      });
    }
    if (s.split !== undefined) {
      const sp = s.split;
      if (!sp || typeof sp !== "object") out.push(`${name}: split is a second picture or clip beside this one: { "media": "after.jpg", "labels": ["Before", "After"] }`);
      else {
        if (typeof sp.media !== "string" || /^[a-z]+:\/\//i.test(sp.media)) out.push(`${name}: split.media is a picture or a video on this computer`);
        else { const file = mediaPath(sp.media, base); if (!existsSync(file) || !statSync(file).isFile()) out.push(`${name}: split.media file not found: ${sp.media}`); else if (!kindOf(file)) out.push(`${name}: split.media: ${sp.media} is not a picture or a video`); }
        one(`${name} split.layout`, sp.layout, SPLIT_LAYOUTS);
        one(`${name} split.corner`, sp.corner, CORNERS);
        if (sp.corner !== undefined && sp.layout !== "pip") out.push(`${name}: split.corner places a small picture ("layout": "pip")`);
        if (sp.labels !== undefined && !(Array.isArray(sp.labels) && sp.labels.length >= 1 && sp.labels.length <= 2 && sp.labels.every((l) => typeof l === "string" && letters(l) <= 20))) out.push(`${name}: split.labels names the pictures, such as ["Before", "After"], each 20 characters at most`);
        if (sp.mediaStart !== undefined && !(typeof sp.mediaStart === "number" && sp.mediaStart >= 0)) out.push(`${name}: split.mediaStart is seconds into the second clip`);
        if (!s.media) out.push(`${name}: a split needs this scene's own picture or video ("media") beside the second one`);
        if ((sp.layout || "stack") !== "pip" && (s.camera !== undefined || s.fit === "contain")) out.push(`${name}: a scene split in two has no camera move and no "fit": "contain"; each picture fills its half`);
      }
    }
    if (s.speaker !== undefined) {
      if (!spec.speakers || !spec.speakers[s.speaker]) out.push(`${name}: speaker "${s.speaker}" is not in "speakers"`);
      if (s.voice) out.push(`${name}: a scene has a speaker (a made voice) or a voice (your recording), not both`);
    }
    const isClip = s.media && kindOf(s.media) === "video";
    if (s.clipSound !== undefined) {
      if (!(typeof s.clipSound === "boolean" || (typeof s.clipSound === "number" && s.clipSound > 0 && s.clipSound <= 1))) out.push(`${name}: clipSound is true (keep the clip's own sound) or a volume above 0 and at most 1`);
      if (!isClip) out.push(`${name}: clipSound keeps a video clip's own sound; this scene has no video`);
    }
    if (s.speed !== undefined) {
      if (!(typeof s.speed === "number" && s.speed >= SPEED_RANGE[0] && s.speed <= SPEED_RANGE[1])) out.push(`${name}: speed is from ${SPEED_RANGE[0]} (slow motion) to ${SPEED_RANGE[1]} (fast), 1 is as filmed`);
      if (!isClip) out.push(`${name}: speed is for a video clip; this scene has no video`);
    }
    // A clip of someone talking: its own speech is heard, and the captions are what was said.
    if (s.speech !== undefined) {
      if (s.speech !== true && !(s.speech && typeof s.speech === "object" && !Array.isArray(s.speech))) out.push(`${name}: speech is true (caption what the clip's speaker says), or { "language": "hi" }`);
      else if (typeof s.speech === "object" && s.speech.language !== undefined && !/^[a-z]{2,3}$/.test(String(s.speech.language))) out.push(`${name}: speech.language is a language code such as "en", "hi" or "ta"; left out, the language is worked out by listening`);
      if (typeof s.speech === "object" && s.speech.model !== undefined && !["tiny", "base", "small", "medium", "large-v3"].includes(s.speech.model)) out.push(`${name}: speech.model is "tiny", "base", "small" (default), "medium" or "large-v3": bigger hears better and takes longer`);
      if (!isClip) out.push(`${name}: speech captions what a video clip's speaker says; this scene has no video`);
      if (s.say || s.voice || s.speaker) out.push(`${name}: a scene with speech takes its words from the clip; leave out "say", "voice" and "speaker"`);
      if (s.speed !== undefined && s.speed !== 1) out.push(`${name}: a clip of someone talking plays at its own speed; leave out "speed"`);
      if (s.seconds !== undefined) out.push(`${name}: a scene with speech lasts as long as its clip; cut it with "mediaStart" and "mediaEnd", not "seconds"`);
      if (s.clipSound === false) out.push(`${name}: a scene with speech keeps the clip's sound; leave out "clipSound": false`);
    }
    if (s.tidy !== undefined) {
      const t = s.tidy;
      if (t !== true && !(t && typeof t === "object" && !Array.isArray(t))) out.push(`${name}: tidy is true (cut the silences and the ums), or { "gap": 0.6, "fillers": false }`);
      else if (typeof t === "object") {
        if (t.gap !== undefined && !(typeof t.gap === "number" && t.gap >= 0.2 && t.gap <= 3)) out.push(`${name}: tidy.gap is the longest pause to keep, in seconds, from 0.2 to 3`);
        if (t.fillers !== undefined && typeof t.fillers !== "boolean") out.push(`${name}: tidy.fillers is true (cut "um" and "uh") or false`);
      }
      if (!s.speech) out.push(`${name}: tidy cuts the silences out of someone talking; it needs "speech": true`);
    }
    if (s.focus !== undefined) {
      if (s.focus !== "face") out.push(`${name}: focus is "face" (keep the speaker's face in the frame)`);
      if (!isClip) out.push(`${name}: focus finds a face in a video clip; this scene has no video`);
      if (s.camera !== undefined) out.push(`${name}: focus places the picture by itself; leave out "camera"`);
      if (s.split !== undefined) out.push(`${name}: a scene split in two has no focus; each picture fills its half`);
    }
    for (const k of ["mediaStart", "mediaEnd"]) if (s[k] !== undefined && !(typeof s[k] === "number" && s[k] >= 0)) out.push(`${name}: ${k} is seconds into the clip`);
    if (s.mediaEnd !== undefined) {
      if (!isClip) out.push(`${name}: mediaEnd cuts a video clip; this scene has no video`);
      else if (typeof s.mediaEnd === "number" && s.mediaEnd - (s.mediaStart || 0) < 0.3) out.push(`${name}: mediaEnd comes after mediaStart, by 0.3 seconds or more`);
    }
    if (s.hold !== undefined && !(typeof s.hold === "number" && s.hold >= 0 && s.hold <= HOLD_MAX)) out.push(`${name}: hold is the quiet seconds after the voice, from 0 to ${HOLD_MAX}`);
    if (s.voice) { /* any script: the voice is the person's own */ }
    else if (s.say && script && !script.test.test(s.say)) out.push(`${name}: a ${LANGUAGES[language]} reel is spoken from ${script.name} script; "say" has none`);
    if (!s.voice && s.say && language === "en" && INDIC.test(s.say)) out.push(`${name}: "say" is in an Indian script but the reel's language is English; set "language" to ${Object.keys(SCRIPTS).join(", ")} or hinglish`);
    if (!s.voice && s.say && language === "hinglish" && !/[a-z]/i.test(s.say)) out.push(`${name}: a Hinglish reel is written in Roman letters ("Subah uthte hi paani piyo"); for Devanagari set "language": "hi"`);
    one(`${name} motion`, s.motion, MOTIONS);
    one(`${name} transition`, s.transition, TRANSITIONS);
    one(`${name} textAnimation`, s.textAnimation, TEXT_ANIMATIONS);
    one(`${name} fit`, s.fit, FITS);
    one(`${name} textPosition`, s.textPosition, POSITIONS);
    // "\n" in the words starts a new line, as a verse needs.
    const lines = String(s.text || "").split("\n");
    if (s.text && lines.length > 4) out.push(`${name}: the words on screen are ${lines.length} lines; keep them to 4`);
    for (const line of lines) if (letters(line) > 70) out.push(`${name}: a line of the words on screen is ${letters(line)} characters; keep each line under 70`);
    if (s.camera !== undefined) {
      if (!s.camera || typeof s.camera !== "object" || s.camera.from === undefined || s.camera.to === undefined) out.push(`${name}: camera needs where it starts and ends: { "from": { "x": 0.5, "y": 0.3, "zoom": 2 }, "to": "whole" }`);
      else for (const k of ["from", "to"]) { const bad = cameraProblem(s.camera[k]); if (bad) out.push(`${name}: camera.${k}: ${bad}`); }
      if (s.camera && !s.media) out.push(`${name}: a camera move needs a picture or a video ("media")`);
    }
    if (s.art !== undefined) {
      // What an image maker should draw for this scene; the reel's one style line is added to it.
      if (typeof s.art !== "string" || !s.art.trim() || letters(s.art) > 400) out.push(`${name}: art says in a sentence or two what the picture shows (400 characters at most)`);
      else {
        if (!spec.art?.style) out.push(`${name}: art needs the reel's one style line: "art": { "style": "..." } at the top`);
        for (const m of s.art.matchAll(/\{([^}]*)\}/g)) if (!(spec.art?.subjects || {})[m[1]]) out.push(`${name}: art names {${m[1]}}, which is not in art.subjects`);
        if (!s.media) out.push(`${name}: say where the picture will be saved, such as "media": "media/${s.id || "scene"}.png"`);
        else if (kindOf(s.media) !== "image") out.push(`${name}: a picture made from a prompt is saved as an image (${s.media} is not one)`);
      }
    }
    if (s.transitionSeconds !== undefined && !(typeof s.transitionSeconds === "number" && s.transitionSeconds >= TRANSITION_RANGE[0] && s.transitionSeconds <= TRANSITION_RANGE[1])) out.push(`${name}: transitionSeconds is from ${TRANSITION_RANGE[0]} to ${TRANSITION_RANGE[1]}`);
    if (s.transitionSeconds !== undefined && (i === 0 || s.transition === "cut")) out.push(`${name}: transitionSeconds needs a transition; ${i === 0 ? "the first scene has none" : "a cut has no length"}`);
    if (s.media) {
      if (/^[a-z]+:\/\//i.test(s.media)) out.push(`${name}: media must be a file on this computer, not a web address`);
      else {
        const file = mediaPath(s.media, base);
        if ((!existsSync(file) || !statSync(file).isFile()) && s.art) { if (!pending) out.push(`${name}: its picture is not made yet (${s.media}). Make it from the prompts sheet (make.mjs <reel.json> --prompts) and save it under that name`); }
        else if (!existsSync(file) || !statSync(file).isFile()) out.push(`${name}: media file not found: ${s.media}`);
        else if (!kindOf(file)) out.push(`${name}: ${s.media} is not a picture (${IMAGE_TYPES.join(" ")}) or a video (${VIDEO_TYPES.join(" ")})`);
      }
    }
  });
  if (spec.art !== undefined) {
    const a = spec.art;
    if (!a || typeof a !== "object" || typeof a.style !== "string" || !a.style.trim()) out.push('art: give one style line every picture shares: { "style": "soft watercolour, warm gold and saffron, gentle morning light" }');
    else {
      if (letters(a.style) > 300) out.push("art.style: keep the style line under 300 characters");
      if (a.avoid !== undefined && (typeof a.avoid !== "string" || letters(a.avoid) > 200)) out.push("art.avoid: what no picture should have, in under 200 characters");
      if (a.subjects !== undefined && (!a.subjects || typeof a.subjects !== "object" || Array.isArray(a.subjects) || !Object.entries(a.subjects).every(([k, v]) => /^[a-z0-9-]+$/.test(k) && typeof v === "string" && v.trim() && letters(v) <= 300))) out.push('art.subjects: a name in small letters for each person or thing that returns, with its fixed description: { "krishna": "Krishna, blue skin, peacock feather, yellow silk" }');
    }
  }
  if (denoiseProblem(spec.denoise)) out.push(denoiseProblem(spec.denoise));
  if (spec.transitionSounds !== undefined && !(typeof spec.transitionSounds === "boolean" || (typeof spec.transitionSounds === "number" && spec.transitionSounds > 0 && spec.transitionSounds <= 1))) out.push("transitionSounds is true (a soft whoosh on every moving transition), false, or a volume above 0 and at most 1");
  if (spec.hold !== undefined && !(typeof spec.hold === "number" && spec.hold >= 0 && spec.hold <= HOLD_MAX)) out.push(`hold is the quiet seconds after each spoken line, from 0 to ${HOLD_MAX}`);
  if (spec.sounds !== undefined) {
    if (!Array.isArray(spec.sounds)) out.push('sounds: write it as a list, such as [{ "sound": "bell", "at": "verse" }]');
    else spec.sounds.forEach((x, k) => {
      const tag = `sound ${k + 1}`;
      if (!x || typeof x !== "object") return out.push(`${tag}: write it as { "sound": "bell", "at": "verse" } or { "file": "sounds/flute.mp3", "at": 4.5 }`);
      if (!!x.sound === !!x.file) out.push(`${tag}: give either "sound" (${BUILT_IN_SOUNDS.join(", ")}) or "file" (your own sound)`);
      if (x.sound !== undefined && !BUILT_IN_SOUNDS.includes(x.sound)) out.push(`${tag}: "${x.sound}" is not one of: ${BUILT_IN_SOUNDS.join(", ")}`);
      if (x.file !== undefined) {
        if (typeof x.file !== "string" || /^[a-z]+:\/\//i.test(x.file)) out.push(`${tag}: file is a sound on this computer, not a web address`);
        else { const file = mediaPath(x.file, base); if (!existsSync(file) || !statSync(file).isFile()) out.push(`${tag}: file not found: ${x.file}`); else if (!AUDIO_TYPES.includes(extname(file).toLowerCase())) out.push(`${tag}: ${x.file} is not a sound file (${AUDIO_TYPES.join(" ")})`); }
      }
      if (typeof x.at === "string" ? !spec.scenes.some((s) => s.id === x.at) : !(typeof x.at === "number" && x.at >= 0)) out.push(`${tag}: "at" is a scene's id (the sound starts with that scene) or seconds from the reel's start`);
      if (x.offset !== undefined && typeof x.offset !== "number") out.push(`${tag}: offset is seconds after "at" (negative for before)`);
      if (x.volume !== undefined && !(typeof x.volume === "number" && x.volume > 0 && x.volume <= 1)) out.push(`${tag}: volume is above 0 and at most 1`);
      if (x.seconds !== undefined && !(typeof x.seconds === "number" && x.seconds >= 0.5 && x.seconds <= 60)) out.push(`${tag}: seconds is how long the sound lasts, from 0.5 to 60`);
    });
  }
  if (spec.music?.file) {
    const file = mediaPath(spec.music.file, base);
    if (!existsSync(file)) out.push(`music: file not found: ${spec.music.file}`);
    else if (!AUDIO_TYPES.includes(extname(file).toLowerCase()) && !VIDEO_TYPES.includes(extname(file).toLowerCase())) out.push(`music: ${spec.music.file} is not an audio file`);
  }
  if (spec.captions?.position && spec.scenes.some((s) => s.text && (s.textPosition || "top") === spec.captions.position)) out.push(`captions and on-screen words share the "${spec.captions.position}" position in at least one scene: move one of them`);
  return out;
}

// How long the voice will take, before there is a voice: for planning only.
export const estimateMs = (say, language) => Math.round((words(say).length / (language === "en" ? 2.6 : 2.3)) * 1000) + 250;

// Word times for a person's own recording, which has no word marks of its own. Lines of
// "say" start where lineStarts says, or share the recording by their length; inside a
// line each word takes time by its length, and a comma or a full stop takes a little more.
export function spreadWords(say, ms, lineStarts) {
  const weight = (w) => letters(w) + (/[,;:]$/.test(w) ? 2 : /[.!?।॥]["')]?$/.test(w) ? 4 : 0) + 1;
  const lines = String(say || "").split("\n").map(words).filter((l) => l.length);
  const all = lines.reduce((n, l) => n + l.reduce((m, w) => m + weight(w), 0), 0) || 1;
  const usable = Math.max(200, ms - 150);
  const out = [];
  let at = 0;
  lines.forEach((line, i) => {
    const size = line.reduce((m, w) => m + weight(w), 0);
    const start = lineStarts ? Math.min(usable, lineStarts[i] * 1000) : at;
    const end = lineStarts ? (i + 1 < lines.length ? Math.min(usable, lineStarts[i + 1] * 1000) : usable) : at + (size / all) * usable;
    let run = 0;
    line.forEach((text, k) => { out.push({ text, ms: Math.round(start + (run / size) * (end - start) * (lineStarts ? 0.92 : 1)), ...(k === line.length - 1 && i < lines.length - 1 ? { br: true } : {}) }); run += weight(text); });
    at = end;
  });
  return out;
}

// The prompts sheet: one prompt per scene that asks for a picture, each made of what the
// scene shows, the reel's one style line, the frame's shape, and where to leave room for
// words. It makes no pictures; the person takes each prompt to an image maker.
export const ART_AVOID = "no text, no letters, no captions, no watermark, no border, no frame";
export function artPrompts(spec, timeline) {
  const frame = frameOf(spec), a = spec.art || {};
  const tall = frame.H > frame.W, shape = frame.shape, kindWord = frame.H === frame.W ? "square" : tall ? "portrait" : "landscape";
  const captions = (spec.captions?.style || "karaoke") !== "none" ? spec.captions?.position || "bottom" : null;
  const band = { top: "the top third", middle: "the middle", bottom: "the bottom third" };
  return spec.scenes.map((s, i) => ({ s, t: timeline.scenes[i] })).filter(({ s }) => s.art).map(({ s, t }) => {
    const subject = s.art.trim().replace(/\{([^}]*)\}/g, (_, k) => { const [who, ...rest] = a.subjects[k].split(","); return rest.length ? `${who.trim()} (${rest.join(",").trim()})` : who.trim(); }).replace(/[.\s]+$/, "");
    const quiet = [...new Set([s.text ? band[t.textPosition] : null, (s.say || s.voice || s.speech) && captions ? band[captions] : null].filter(Boolean))];
    const zoom = t.camera ? Math.max(t.camera.from.zoom, t.camera.to.zoom) : 1.2;
    const need = { w: frame.W, h: frame.H };
    const lines = [`${subject}.`, `${a.style.trim().replace(/[.\s]+$/, "")}.`, `${kindWord[0].toUpperCase()}${kindWord.slice(1)} picture, ${shape}.`];
    if (quiet.length) lines.push(`Keep ${quiet.join(" and ")} of the picture calm and uncluttered, with nothing important there; words will be placed over it.`);
    if (t.camera && zoom > 1.5) lines.push("Fine detail throughout; the camera will move in close.");
    lines.push(`${[ART_AVOID, a.avoid?.trim()].filter(Boolean).join(", ")}.`);
    return { id: s.id, saveAs: s.media, prompt: lines.join(" "), shape, need, zoom, quiet, made: existsSync(mediaPath(s.media, a.base || ".")) };
  });
}

// Scenes placed on the clock. narration: narration.json's scenes by id, or null to estimate.
// beat: { first, every, until } in milliseconds, when scene changes should land on the music's beat.
export function buildTimeline(spec, narration, beat) {
  const look = lookOf(spec);
  // First the lengths, then the transitions (each depends on its neighbours' lengths).
  const pre = spec.scenes.map((s, i) => {
    const voiced = narration?.[s.id];
    const spoken = !!(s.say || s.voice);
    // A clip of someone talking lasts as long as the stretch of it that is used, and its
    // words (heard from the clip) sit on the clip's own clock: no lead-in, no tail.
    const speech = !!s.speech;
    const audioMs = speech && voiced ? voiced.ms : spoken ? (voiced ? voiced.ms : estimateMs(s.say || "", spec.language || "en")) : 0;
    // A hold is quiet time after the voice, so a line can land before the next one starts.
    const hold = spoken ? Math.round((s.hold ?? spec.hold ?? look.hold) * 1000) : 0;
    // A clip that was given an end, with nothing said, runs for the stretch cut from it.
    const cut = !spoken && !s.seconds && s.mediaEnd !== undefined ? Math.max(1200, Math.round(((s.mediaEnd - (s.mediaStart || 0)) / (s.speed || 1)) * 1000)) : null;
    // A card with nothing said stays long enough to be read.
    const codeLines = s.code ? String(s.code.text).replace(/\s+$/, "").split("\n").length : 0;
    const card = s.quote ? Math.min(8, Math.max(3.5, words(s.quote.text).length * 0.38 + 1.6)) : s.stat ? 3.6
      : s.chart ? 3.2 + s.chart.values.length * 0.25 : s.diagram ? 1.6 + s.diagram.steps.length * 0.8 : s.code ? Math.min(9, 2.4 + codeLines * 0.35) : SILENT_MS / 1000;
    // A button needs time to land and be tapped, a number time to count, a chart, diagram or code time to build and be read.
    const floor = s.cta && !s.endCard ? 3000 : s.stat ? 3000 : s.chart || s.diagram || s.code ? Math.round(card * 1000 * 0.8) : 0;
    const dur = Math.max(floor, speech && voiced ? Math.max(1200, voiced.ms) : spoken ? LEAD_MS + audioMs + TAIL_MS + hold : cut ?? Math.round((s.seconds || card) * 1000));
    return { voiced, spoken, speech, audioMs, hold, dur, pad: 0, transition: i === 0 ? "cut" : s.transition || look.transition };
  });
  pre.forEach((p, i) => {
    const s = spec.scenes[i];
    // A transition never takes more than 6 tenths of the scene it leaves or the scene it enters.
    const asked = s.transitionSeconds ? s.transitionSeconds * 1000 : p.transition === "dissolve" ? DISSOLVE_MS : TRANSITION_MS;
    const room = Math.round(Math.min(p.dur, pre[i - 1]?.dur ?? p.dur) * (s.transitionSeconds || p.transition === "dissolve" ? 0.6 : 0.4));
    p.transitionMs = p.transition === "cut" ? 0 : Math.min(asked, room);
  });
  // On the beat: each scene is held a little longer, so the change to the next one (the
  // middle of its transition) lands on the next beat of the music.
  let onBeat = 0;
  if (beat) {
    let clock = 0;
    for (let i = 0; i < pre.length - 1; i++) {
      const change = clock + pre[i].dur + pre[i + 1].transitionMs / 2;
      if (change < beat.until) {
        const next = beat.first + Math.max(0, Math.ceil((change - beat.first - 40) / beat.every)) * beat.every;
        pre[i].pad = Math.max(0, Math.round(next - change));
        pre[i].dur += pre[i].pad;
        onBeat++;
      }
      clock += pre[i].dur;
    }
  }
  let at = 0;
  const frame = frameOf(spec);
  const scenes = spec.scenes.map((s, i) => {
    const { voiced, spoken, speech, audioMs, hold, dur, transition, transitionMs, pad } = pre[i];
    const lead = speech ? 0 : LEAD_MS, said = speech ? (voiced?.words || []).map((w) => w.text).join(" ") : s.say;
    // When a graphic arrives and leaves, in milliseconds into its scene: at its "at", or
    // as its "on" word is spoken; it stays for its "seconds", or to the scene's end.
    const span = (x, defAt, defSecs, need = 800) => {
      let a = Math.round((x.at ?? defAt) * 1000);
      if (x.on) { const k = wordIndex(said, x.on), w = voiced?.words?.[k]; a = lead + (w ? w.ms : Math.round((Math.max(0, k) / Math.max(1, words(said).length)) * audioMs)); }
      a = Math.max(0, Math.min(a, dur - need));
      const secs = x.seconds ?? defSecs;
      return { at: a, end: secs ? Math.min(dur, a + Math.round(secs * 1000)) : dur };
    };
    const cta = s.cta ? (typeof s.cta === "string" ? { kind: s.cta } : s.cta) : null, step = s.step ? (typeof s.step === "number" ? { n: s.step } : s.step) : null;
    const scene = {
      id: s.id, index: i, start: at, dur, end: at + dur, audioMs, hold, beatPad: pad, own: !!s.voice, speech, speaker: s.speaker || null, voiceAt: spoken ? at + LEAD_MS : speech ? at : null,
      say: s.say || "", text: s.text || "", textStress: s.textStress || [], endCard: !!s.endCard, textPosition: s.textPosition || "top", textAnimation: s.textAnimation || look.textAnimation,
      motion: s.motion || MOTIONS[i % 6], fit: s.fit || "cover", transition, transitionMs,
      camera: s.camera && s.media ? { from: cameraPoint(s.camera.from), to: cameraPoint(s.camera.to), steady: !!s.camera.steady } : null,
      speed: s.speed || 1, clipSound: s.clipSound ?? speech ? ((s.clipSound ?? true) === true ? (spoken ? 0.25 : 1) : s.clipSound) : 0,
      words: voiced ? voiced.words.map((w, k) => ({ text: w.text, at: at + lead + w.ms, ...(w.br ? { br: true } : {}), ...(s.sayStress?.includes(k) ? { stress: true } : {}) })) : [],
      audio: voiced?.file || null,
      opener: !!s.opener, openerText: s.openerText || "",
      callouts: (s.callouts || []).map((c, k) => ({ shape: c.shape, x: c.x, y: c.y, size: c.size ?? null, w: c.w ?? null, h: c.h ?? null, label: c.label || "", from: c.from || null, ...span(c, 0.6 + 0.5 * k, 0) })),
      lowerThird: s.lowerThird ? { title: s.lowerThird.title, subtitle: s.lowerThird.subtitle || "", ...span(s.lowerThird, 0.5, 4.5) } : null,
      step: step ? { n: step.n, of: step.of || 0 } : null,
      stat: s.stat ? { value: s.stat.value, from: s.stat.from ?? 0, prefix: s.stat.prefix || "", suffix: s.stat.suffix || "", decimals: s.stat.decimals ?? 0, label: s.stat.label || "", of: s.stat.of || 0 } : null,
      quote: s.quote ? { text: s.quote.text, by: s.quote.by || "" } : null,
      chart: s.chart ? { type: s.chart.type || "bar", values: s.chart.values.map((v) => ({ label: v.label, value: v.value })), prefix: s.chart.prefix || "", suffix: s.chart.suffix || "", decimals: s.chart.decimals ?? 0, title: s.chart.title || "", highlight: s.chart.highlight ?? null } : null,
      diagram: s.diagram ? { steps: s.diagram.steps, layout: s.diagram.layout || null, title: s.diagram.title || "", loop: !!s.diagram.loop } : null,
      code: s.code ? { lines: String(s.code.text).replace(/\s+$/, "").replace(/\t/g, "  ").split("\n"), highlight: s.code.highlight || [], language: s.code.language || "" } : null,
      cta: cta ? { kind: cta.kind, text: cta.text || CTA_KINDS[cta.kind], ...span(cta, s.endCard ? 0.7 : 0.8, 0, 2200) } : null,
      icons: (s.icons || []).map((c, k) => ({ icon: c.icon || null, emoji: c.emoji || null, x: c.x ?? null, y: c.y ?? null, size: c.size ?? 0.15, color: c.color || null, ...span(c, 0.7 + 0.35 * k, 0) })),
      split: s.split && s.media ? { layout: s.split.layout || (frame.H >= frame.W ? "stack" : "side"), corner: s.split.corner || "top-right", labels: s.split.labels || [] } : null,
    };
    at += dur;
    return scene;
  });
  return { scenes, total: at, onBeat };
}

// Captions: the fewest groups of words that fit the style, never crossing a
// sentence end, each shown from its first word until the next group starts.
export function buildCaptions(timeline, styleId) {
  const style = CAPTION_STYLES[styleId] || CAPTION_STYLES.karaoke;
  const out = [];
  for (const scene of timeline.scenes) {
    if (!scene.words.length) continue;
    let cur = [];
    const groups = [];
    const flush = () => { if (cur.length) groups.push(cur); cur = []; };
    for (const w of scene.words) {
      const len = letters(cur.map((x) => x.text).join(" ")) + 1 + letters(w.text);
      if (cur.length && (cur.length >= style.words || len > style.chars)) flush();
      cur.push(w);
      if (w.br || /[.!?।॥]["')]?$/.test(w.text)) flush();
    }
    flush();
    // A lone last word reads badly: give it to the group before when that fits.
    for (let i = groups.length - 1; i > 0; i--) {
      if (groups[i].length === 1 && style.words > 1 && groups[i - 1].length > 2 && !groups[i - 1].at(-1).br && !/[.!?।॥]["')]?$/.test(groups[i - 1].at(-1).text)) groups[i].unshift(groups[i - 1].pop());
    }
    const voiceEnd = scene.voiceAt + scene.audioMs;
    groups.forEach((g, i) => out.push({ scene: scene.id, start: g[0].at, end: i + 1 < groups.length ? groups[i + 1][0].at : Math.min(scene.end, voiceEnd + 250), words: g }));
  }
  return out;
}

const stamp = (ms) => {
  const p = (n, l = 2) => String(Math.floor(n)).padStart(l, "0");
  return `${p(ms / 3600000)}:${p((ms / 60000) % 60)}:${p((ms / 1000) % 60)},${p(ms % 1000, 3)}`;
};
export const toSrt = (captions) => captions.map((c, i) => `${i + 1}\n${stamp(c.start)} --> ${stamp(c.end)}\n${c.words.map((w) => w.text).join(" ")}\n`).join("\n");

// What the reel is short of, as things to ask the person for. media: by scene
// id, { kind, width, height, seconds } from the file, or absent.
export function shortfalls(spec, timeline, media) {
  const ask = [], note = [];
  const size = frameOf(spec);
  // An opener, an end card, a counting number and a quote are cards by design, not scenes short of a picture.
  const bare = timeline.scenes.filter((s) => !media[s.id] && !s.endCard && !s.opener && !CARDS.some((k) => s[k]));
  const n = timeline.scenes.filter((s) => !s.endCard && !s.opener).length;
  if (bare.length === n) ask.push(`No pictures or videos yet: all ${n} scenes will be words on a coloured background. Ask for ${Math.min(n, Math.max(3, Math.ceil(n * 0.6)))} or more photos or clips that show the subject.`);
  else if (bare.length > n * 0.4) ask.push(`${bare.length} of ${n} scenes have no picture or video (${bare.map((s) => s.id).join(", ")}). Ask for ${bare.length} more, or accept word cards for those scenes.`);
  for (const s of timeline.scenes) {
    const m = media[s.id];
    if (!m) continue;
    if (m.kind === "image" && s.dur > (s.camera ? STILL_MAX_MS * 2 : STILL_MAX_MS)) ask.push(`Scene "${s.id}" holds one still picture for ${(s.dur / 1000).toFixed(1)} seconds. Ask for a second picture or a video clip for it, or shorten what is said.`);
    // What a clip can fill: from where it starts to where it is cut, at the speed asked.
    const fills = m.kind === "video" && m.seconds ? (Math.min(m.end ?? m.seconds, m.seconds) - (m.start || 0)) / (s.speed || 1) : 0;
    if (m.kind === "video" && m.seconds && fills * 1000 < s.dur - 400) ask.push(`Scene "${s.id}" runs ${(s.dur / 1000).toFixed(1)} seconds but its clip fills ${Math.max(0, fills).toFixed(1)} seconds: the last frame will freeze. Ask for a longer clip, slow it down, or shorten what is said.`);
    const need = s.fit === "contain" ? size.W : Math.max(size.W, size.H * (m.width / m.height));
    if (m.width && Math.min(m.width, m.height) < 0.5 * Math.min(size.W, size.H)) ask.push(`Scene "${s.id}": the ${m.kind} is only ${m.width} x ${m.height} and will look soft at ${size.name}. Ask for a larger one.`);
    else if (m.width && m.width < need * 0.6) note.push(`Scene "${s.id}": the ${m.kind} (${m.width} x ${m.height}) is enlarged to fill the frame; "fit": "contain" would keep it sharp.`);
  }
  // Sanskrit read by a Hindi voice is mispronounced; only a recording gets it right.
  const read = (spec.scenes || []).filter((s) => s.say && !s.voice && (spec.language === "sa"));
  if (read.length) ask.push(`${read.length} Sanskrit scene${read.length === 1 ? " is" : "s are"} read by the Hindi voice (${read.map((s) => s.id).join(", ")}): there is no free Sanskrit voice, and it will mispronounce a shloka. Ask for the person's own recording of each ("voice").`);
  // The script itself: the opening, the words on screen, the pace. Notes for the writer, to fix before asking anyone.
  const slow = spec.look === "cinematic", real = (spec.scenes || []).filter((s) => !s.endCard && !s.opener), first = real[0], last = real.at(-1);
  if (first?.say) {
    const opening = words(String(first.say).split(/(?<=[.!?।])\s/)[0]).length;
    if (opening > 12) note.push(`Script: the opening line is ${opening} words. A hook has about two seconds: say the point in 10 words or fewer, and explain after.`);
    if (/^(hi|hello|hey|welcome|in this (video|reel)|today (we|i)|namaste|नमस्ते|नमस्कार|आज हम|दोस्तों)(?=[\s,.!]|$)/i.test(String(first.say).trim())) note.push("Script: the reel opens with a greeting or an announcement. Open with the point itself; a viewer decides in two seconds.");
  }
  if (first && !first.text && !CARDS.some((k) => first[k]) && real.length > 1 && !slow) note.push("Script: the first scene shows no words. Many people watch with the sound off: give it a short on-screen hook.");
  for (const s of real) if (s.text && words(s.text).length > 9 && !slow) note.push(`Script: scene "${s.id}" shows ${words(s.text).length} words on screen; 7 or fewer read at a glance.`);
  if (!slow) for (const s of timeline.scenes) if (s.audioMs && s.dur > 8000) note.push(`Script: scene "${s.id}" stays on one idea for ${(s.dur / 1000).toFixed(0)} seconds; split it in two.`);
  if (last && real.length > 2 && !last.text && !last.cta && !CARDS.some((k) => last[k]) && !spec.endCard) note.push("Script: the reel ends with no words on screen. End on one thing to do or remember, or add an end card.");
  // Graphics that need a second look before the reel is made.
  for (const s of timeline.scenes) {
    if (s.callouts.length && media[s.id]?.kind === "video") note.push(`Scene "${s.id}": a callout stays where it is put while the clip moves under it. Use it on a still, or on a clip whose subject stays in place.`);
  }
  const opener = timeline.scenes.find((s) => s.opener);
  if (opener && opener.dur > 2200) note.push(`Script: the opener runs ${(opener.dur / 1000).toFixed(1)} seconds before the hook. A viewer decides in two: keep it to 1.5, or drop it.`);
  const secs = timeline.total / 1000;
  if (secs < 7) ask.push(`The reel is only ${secs.toFixed(0)} seconds. Ask what else it should say, or add scenes.`);
  if (size.shape !== "9:16") { /* the Shorts and Reels length limits are for vertical video */ }
  else if (secs > LIMITS.shorts) ask.push(`The reel is ${secs.toFixed(0)} seconds: YouTube Shorts stop at ${LIMITS.shorts}. Cut scenes or shorten what is said.`);
  else if (secs > LIMITS.reels) note.push(`The reel is ${secs.toFixed(0)} seconds: fine for Shorts, but Instagram recommends Reels under ${LIMITS.reels} seconds.`);
  if (n < 3 && secs > 12) note.push(`Only ${n} scene${n === 1 ? "" : "s"} in ${secs.toFixed(0)} seconds: short-form video usually changes picture every 3 to 5 seconds.`);
  return { ask, note };
}
