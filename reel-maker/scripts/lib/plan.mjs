// The reel's rules in one place: what a reel file may say, how scenes are
// timed from the voice, how captions are cut, and what the reel is short of.
import { existsSync, statSync } from "node:fs";
import { resolve, extname, isAbsolute } from "node:path";

// A size is the frame's short side; a shape is its proportions (width : height).
export const SIZES = { hd: 1080, "2k": 1440 };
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
  const shape = shapeOf(spec), s = SHAPES[shape], short = SIZES[spec.size || "hd"];
  const even = (n) => Math.round(n / 2) * 2;
  const W = s.w <= s.h ? short : even((short * s.w) / s.h), H = s.w <= s.h ? even((short * s.h) / s.w) : short;
  return { W, H, shape, name: `${(spec.size || "hd") === "2k" ? "2K" : "HD"} ${s.name} (${W} x ${H}, ${shape})` };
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
// Sounds the skill can make by itself, with no file.
export const BUILT_IN_SOUNDS = ["bell", "drone"];
export const HOLD_MAX = 8;
const INDIC = /[\u0900-\u097f\u0b80-\u0bff\u0c00-\u0c7f\u0d00-\u0d7f]/;
export const MOTIONS = ["zoom-in", "zoom-out", "pan-left", "pan-right", "pan-up", "pan-down", "drift", "none"];
export const TRANSITIONS = ["cut", "fade", "dissolve", "slide-left", "slide-right", "slide-up", "slide-down", "zoom", "blur", "wipe", "iris", "flash"];
// A look is a set of defaults; "effects" turns each part up, down or off.
export const LOOKS = {
  plain: { effects: { glow: 0, vignette: 0, grain: 0, grade: "none", particles: "none" }, type: "sans", transition: "fade", textAnimation: "rise", hold: 0 },
  cinematic: { effects: { glow: 0.6, vignette: 0.6, grain: 0.4, grade: "warm", particles: "dust" }, type: "serif", transition: "dissolve", textAnimation: "fade", hold: 0.5 },
};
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
  if (spec.effects !== undefined) {
    const e = spec.effects;
    if (!e || typeof e !== "object" || Array.isArray(e)) out.push('effects: write it as { "glow": 0.6, "vignette": 0.6, "grain": 0.4, "grade": "warm", "particles": "dust" }');
    else {
      for (const k of Object.keys(e)) if (!["glow", "vignette", "grain", "grade", "particles"].includes(k)) out.push(`effects: "${k}" is not one of: glow, vignette, grain, grade, particles`);
      for (const k of ["glow", "vignette", "grain"]) if (e[k] !== undefined && !(typeof e[k] === "number" && e[k] >= 0 && e[k] <= 1)) out.push(`effects.${k} is a number from 0 (off) to 1 (strongest)`);
      one("effects.grade", e.grade, GRADES);
      one("effects.particles", e.particles, PARTICLES);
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
    if (!s.say && !s.text && !s.voice) out.push(`${name}: it has nothing to say ("say") and nothing to show ("text")`);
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
    const quiet = [...new Set([s.text ? band[t.textPosition] : null, (s.say || s.voice) && captions ? band[captions] : null].filter(Boolean))];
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
export function buildTimeline(spec, narration) {
  let at = 0;
  const look = lookOf(spec);
  const lengths = [];
  const scenes = spec.scenes.map((s, i) => {
    const voiced = narration?.[s.id];
    const spoken = !!(s.say || s.voice);
    const audioMs = spoken ? (voiced ? voiced.ms : estimateMs(s.say || "", spec.language || "en")) : 0;
    // A hold is quiet time after the voice, so a line can land before the next one starts.
    const hold = spoken ? Math.round((s.hold ?? spec.hold ?? look.hold) * 1000) : 0;
    const dur = spoken ? LEAD_MS + audioMs + TAIL_MS + hold : Math.round((s.seconds || SILENT_MS / 1000) * 1000);
    const transition = i === 0 ? "cut" : s.transition || look.transition;
    lengths.push(dur);
    // A transition never takes more than 6 tenths of the scene it leaves or the scene it enters.
    const asked = s.transitionSeconds ? s.transitionSeconds * 1000 : transition === "dissolve" ? DISSOLVE_MS : TRANSITION_MS;
    const room = Math.round(Math.min(dur, lengths[i - 1] ?? dur) * (s.transitionSeconds || transition === "dissolve" ? 0.6 : 0.4));
    const scene = {
      id: s.id, index: i, start: at, dur, end: at + dur, audioMs, hold, own: !!s.voice, voiceAt: spoken ? at + LEAD_MS : null,
      say: s.say || "", text: s.text || "", textPosition: s.textPosition || "top", textAnimation: s.textAnimation || look.textAnimation,
      motion: s.motion || MOTIONS[i % 6], fit: s.fit || "cover", transition, transitionMs: transition === "cut" ? 0 : Math.min(asked, room),
      camera: s.camera && s.media ? { from: cameraPoint(s.camera.from), to: cameraPoint(s.camera.to) } : null,
      words: voiced ? voiced.words.map((w) => ({ text: w.text, at: at + LEAD_MS + w.ms, ...(w.br ? { br: true } : {}) })) : [],
      audio: voiced?.file || null,
    };
    at += dur;
    return scene;
  });
  return { scenes, total: at };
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
  const bare = timeline.scenes.filter((s) => !media[s.id]);
  const n = timeline.scenes.length;
  if (bare.length === n) ask.push(`No pictures or videos yet: all ${n} scenes will be words on a coloured background. Ask for ${Math.min(n, Math.max(3, Math.ceil(n * 0.6)))} or more photos or clips that show the subject.`);
  else if (bare.length > n * 0.4) ask.push(`${bare.length} of ${n} scenes have no picture or video (${bare.map((s) => s.id).join(", ")}). Ask for ${bare.length} more, or accept word cards for those scenes.`);
  for (const s of timeline.scenes) {
    const m = media[s.id];
    if (!m) continue;
    if (m.kind === "image" && s.dur > (s.camera ? STILL_MAX_MS * 2 : STILL_MAX_MS)) ask.push(`Scene "${s.id}" holds one still picture for ${(s.dur / 1000).toFixed(1)} seconds. Ask for a second picture or a video clip for it, or shorten what is said.`);
    if (m.kind === "video" && m.seconds && m.seconds * 1000 < s.dur - 400) ask.push(`Scene "${s.id}" runs ${(s.dur / 1000).toFixed(1)} seconds but its clip is ${m.seconds.toFixed(1)} seconds: the last frame will freeze. Ask for a longer clip or shorten what is said.`);
    const need = s.fit === "contain" ? size.W : Math.max(size.W, size.H * (m.width / m.height));
    if (m.width && Math.min(m.width, m.height) < 0.5 * Math.min(size.W, size.H)) ask.push(`Scene "${s.id}": the ${m.kind} is only ${m.width} x ${m.height} and will look soft at ${size.name}. Ask for a larger one.`);
    else if (m.width && m.width < need * 0.6) note.push(`Scene "${s.id}": the ${m.kind} (${m.width} x ${m.height}) is enlarged to fill the frame; "fit": "contain" would keep it sharp.`);
  }
  // Sanskrit read by a Hindi voice is mispronounced; only a recording gets it right.
  const read = (spec.scenes || []).filter((s) => s.say && !s.voice && (spec.language === "sa"));
  if (read.length) ask.push(`${read.length} Sanskrit scene${read.length === 1 ? " is" : "s are"} read by the Hindi voice (${read.map((s) => s.id).join(", ")}): there is no free Sanskrit voice, and it will mispronounce a shloka. Ask for the person's own recording of each ("voice").`);
  const secs = timeline.total / 1000;
  if (secs < 7) ask.push(`The reel is only ${secs.toFixed(0)} seconds. Ask what else it should say, or add scenes.`);
  if (size.shape !== "9:16") { /* the Shorts and Reels length limits are for vertical video */ }
  else if (secs > LIMITS.shorts) ask.push(`The reel is ${secs.toFixed(0)} seconds: YouTube Shorts stop at ${LIMITS.shorts}. Cut scenes or shorten what is said.`);
  else if (secs > LIMITS.reels) note.push(`The reel is ${secs.toFixed(0)} seconds: fine for Shorts, but Instagram recommends Reels under ${LIMITS.reels} seconds.`);
  if (n < 3 && secs > 12) note.push(`Only ${n} scene${n === 1 ? "" : "s"} in ${secs.toFixed(0)} seconds: short-form video usually changes picture every 3 to 5 seconds.`);
  return { ask, note };
}
