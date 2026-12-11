#!/usr/bin/env node
// Makes a reel (YouTube Shorts, Instagram Reels, feed and wide video) from a reel file:
// voice-over, pictures and clips in motion, transitions, captions, then a check.
//   node make.mjs <reel.json> --plan                 what the reel is short of; makes nothing
//   node make.mjs <reel.json> [--out <file.mp4>] [--work <dir>] [--shape 9:16|16:9|1:1|4:5|5:4] [--size hd|2k] [--fps 24|30|60] [--range sdr|hdr]
//   node make.mjs <reel.json> --draft                 a quick small copy to look at before the real one
//   node make.mjs <reel.json> --scene <id>            only that scene, to check a change
//   node make.mjs <reel.json> --shape 9:16,1:1        the same reel in several shapes
//   node make.mjs --voices                            the voices this computer can use
//   node make.mjs --doctor                            what this computer still needs
//   node make.mjs <reel.json> --clean                 delete the work folder
import { readFileSync, writeFileSync, mkdirSync, existsSync, rmSync, readdirSync, createReadStream } from "node:fs";
import { spawn, spawnSync } from "node:child_process";
import { join, resolve, dirname, basename, normalize, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "node:http";
import { once } from "node:events";
import { tmpdir } from "node:os";
import { launch, connect, shutdown, parseArgs, findBrowser } from "./lib/cdp.mjs";
import { SIZES, SHAPES, shapeOf, frameOf, DRAFT, FPS, RANGES, CAPTION_STYLES, TRANSITION_MS, LANGUAGES, SCRIPTS, VOICE_LANGUAGE, VOICE_DEFAULT, withBrand, prepare, specProblems, LOOKS, MOVING_TRANSITIONS, wordIndex, lookOf, spreadWords, artPrompts, buildTimeline, buildCaptions, toSrt, shortfalls, kindOf, mediaPath, SAFE_ZONES } from "./lib/plan.mjs";
import { hlgCube } from "./lib/hdr.mjs";
import { wordsIn, keepRanges, keptSeconds, placeWords, faceCamera, hearLanguage } from "./lib/speech.mjs";
import { hear, findFaces, cutClip, canHear, canSeeFaces, HEAR_PACKAGE, FACES_PACKAGE } from "./lib/hear.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const args = parseArgs(process.argv.slice(2));
const die = (message, code = 1) => { console.error(message); process.exit(code); };
const has = (cmd, flag = "--version") => spawnSync(cmd, [flag], { stdio: "ignore" }).status === 0;
const edge = (argv) => (has("uv") ? ["uv", ["run", "--quiet", "--with", "edge-tts==7.4.2", join(here, "narrate_edge.py"), ...argv]] : [has("python3") ? "python3" : "python", [join(here, "narrate_edge.py"), ...argv]]);

if (args.voices) {
  if (process.platform === "darwin") { console.log("On this Mac, offline (natural voices):"); spawnSync("swift", [join(here, "narrate.swift"), "--voices"], { stdio: "inherit" }); }
  console.log("\nNeural voices, free, need internet (the text is sent to Microsoft):");
  const [cmd, argv] = edge(["--voices"]);
  spawnSync(cmd, argv, { stdio: "inherit" });
  process.exit(0);
}

if (args.doctor) {
  // What this computer has, and what it still needs, before the first reel.
  const rows = [];
  const major = Number(process.versions.node.split(".")[0]);
  rows.push([major >= 18, `Node.js ${process.versions.node}`, "needs Node.js 18 or newer"]);
  rows.push([has("ffmpeg", "-version") && has("ffprobe", "-version"), "ffmpeg", "macOS: brew install ffmpeg; Windows: winget install ffmpeg; Linux: sudo apt install ffmpeg"]);
  let browser = null;
  try { browser = findBrowser(); } catch { /* none */ }
  rows.push([!!browser, browser ? `a browser (${basename(browser)})` : "a browser", "install Chrome, Edge, Brave or Chromium"]);
  const py = has("python3") ? "python3" : "python";
  const neural = has("uv") || spawnSync(py, ["-c", "import edge_tts"], { stdio: "ignore" }).status === 0;
  rows.push([neural, "the free neural voices", "macOS: brew install uv; Windows: winget install astral-sh.uv; Linux: see docs.astral.sh/uv"]);
  rows.push([canHear(), "listening to clips (optional: captions from what a clip's speaker says, tidying, long recording to clips)", `install uv, or: pip install ${HEAR_PACKAGE}`]);
  rows.push([canSeeFaces(), "finding faces (optional: \"focus\": \"face\")", `install uv, or: pip install ${FACES_PACKAGE}`]);
  if (process.platform === "darwin") {
    const natural = /\S/.test((spawnSync("swift", [join(here, "narrate.swift"), "--voices"], { encoding: "utf8" }).stdout || "").replace(/No natural voice.*/s, ""));
    rows.push([natural, "a natural voice on this Mac (optional, for English with nothing sent out)", "System Settings > Accessibility > Read & Speak > System voice: pick a Siri voice once"]);
  }
  for (const [ok, what, fix] of rows) console.log(`  ${ok ? "ready  " : "missing"}  ${what}${ok ? "" : `: ${fix}`}`);
  const missing = rows.filter(([ok, what]) => !ok && !/optional/.test(what)).length;
  console.log(missing ? `\n${missing} thing${missing === 1 ? "" : "s"} to install before the first reel.` : "\nEverything is ready.");
  process.exit(missing ? 1 : 0);
}

const specPath = args._[0];
if (!specPath) die("usage: make.mjs <reel.json> [--plan] [--prompts [file.md]] [--draft] [--scene <id>] [--out <file.mp4>] [--work <dir>] [--shape 9:16|16:9|1:1|4:5|5:4, or several with commas] [--size hd|2k] [--fps 24|30|60] [--range sdr|hdr] | --voices | --doctor | --clean", 2);
if (!existsSync(specPath)) die(`No reel file at ${specPath}`, 2);
let spec;
try { spec = JSON.parse(readFileSync(specPath, "utf8")); } catch (e) { die(`${specPath} is not valid JSON: ${e.message}`, 2); }
const base = dirname(resolve(specPath));
const name = basename(specPath).replace(/\.json$/i, "");
// A brand file holds what every reel of a channel shares: colours, captions, look, voice,
// logo, handle, end card. "brand.json" beside the reel file is used by itself; a reel
// file's own value always wins. "brand": false leaves it out.
let brandFrom = null;
if (spec.brand !== false) {
  const named = typeof spec.brand === "string" ? resolve(base, spec.brand) : null;
  if (named && !existsSync(named)) die(`brand: no brand file at ${spec.brand}`, 2);
  const found = named || (basename(specPath).toLowerCase() !== "brand.json" && existsSync(join(base, "brand.json")) ? join(base, "brand.json") : null);
  let brand = spec.brand && typeof spec.brand === "object" ? spec.brand : null;
  if (found) {
    try { brand = JSON.parse(readFileSync(found, "utf8")); } catch (e) { die(`${found} is not valid JSON: ${e.message}`, 2); }
    brandFrom = found;
    // File names in a brand file are beside the brand file.
    const at = dirname(found);
    if (typeof brand.logo === "string") brand.logo = resolve(at, brand.logo);
    if (brand.music && typeof brand.music.file === "string") brand.music = { ...brand.music, file: resolve(at, brand.music.file) };
  }
  if (brand) spec = withBrand(spec, brand);
}
delete spec.brand;
for (const k of ["size", "range"]) if (args[k]) spec[k] = String(args[k]).toLowerCase();
// --look tries another named look on the same reel without editing the file.
if (args.look) spec.look = String(args.look).toLowerCase();
// One shape, or several in one go.
const shapeList = (args.shape ? String(args.shape).split(",") : spec.shapes || []).map((x) => String(x).trim().toLowerCase()).filter(Boolean);
if (shapeList.length) spec.shape = shapeList[0];
if (args.shape) delete spec.shapes;
if (args.fps) spec.fps = Number(args.fps);
const work = resolve(args.work || join(tmpdir(), `reel-maker-${name}`));
if (args.clean) { rmSync(work, { recursive: true, force: true }); console.log(`Deleted ${work}`); process.exit(0); }

// Pictures still to be made from their prompts may be missing while planning or writing the prompts.
const pending = !!(args.plan || args.prompts);
const problems = specProblems(spec, base, { pending });
if (problems.length) die(`The reel file is not ready:\n${problems.map((p) => `  - ${p}`).join("\n")}`);
for (const tool of ["ffmpeg", "ffprobe"]) if (!has(tool, "-version")) die(`${tool} is not installed. Install ffmpeg (macOS: brew install ffmpeg; Windows: winget install ffmpeg; Linux: apt install ffmpeg).`);

if (shapeList.length > 1 && !args.plan && !args.prompts) {
  const bad = shapeList.find((x) => !SHAPES[shapeOf({ shape: x })]);
  if (bad) die(`shape: "${bad}" is not one of: ${Object.keys(SHAPES).join(", ")}`);
  // Each shape is its own run in the same work folder, so the voice is made once.
  const self = fileURLToPath(import.meta.url), stem = (args.out ? resolve(args.out) : join(base, `${name}${args.draft ? "-draft" : ""}.mp4`)).replace(/\.mp4$/i, "");
  const pass = Object.entries(args).filter(([k]) => !["_", "shape", "out", "work"].includes(k)).flatMap(([k, v]) => (v === true ? [`--${k}`] : [`--${k}`, String(v)]));
  const made = [];
  for (const sh of shapeList) {
    const file = `${stem}-${shapeOf({ shape: sh }).replace(":", "x")}.mp4`;
    console.log(`\n==== ${shapeOf({ shape: sh })} ====`);
    const r = spawnSync(process.execPath, [self, specPath, ...pass, "--shape", sh, "--out", file, "--work", work], { stdio: "inherit" });
    if (r.status !== 0) die(`\nThe ${sh} reel failed; ${made.length} of ${shapeList.length} shapes were made.`, r.status || 1);
    made.push(file);
  }
  console.log(`\nMade ${made.length} shapes:\n${made.map((x) => `  ${x}`).join("\n")}`);
  process.exit(0);
}
prepare(spec);
if (args.scene) {
  // One scene alone, to look at a change without making the whole reel.
  const only = spec.scenes.find((s) => s.id === String(args.scene));
  if (!only) die(`--scene: "${args.scene}" is not a scene's id (${spec.scenes.map((s) => s.id).join(", ")})`, 2);
  spec.scenes = [only];
  spec.sounds = (spec.sounds || []).filter((x) => x.at === only.id);
  delete spec.cover;
}
if (args.draft) { spec.draft = true; spec.fps = DRAFT.fps; spec.range = "sdr"; }
const size = frameOf(spec), fps = spec.fps || 30, range = spec.range || "sdr", language = spec.language || "en";
const out = resolve(args.out || join(base, `${name}${args.scene ? `-${args.scene}` : ""}${args.draft ? "-draft" : ""}.mp4`));
// A named look brings its colours and caption style; the reel file's own win.
const named = LOOKS[spec.look] || {};
if (named.captions && !spec.captions?.style) spec.captions = { ...(spec.captions || {}), style: named.captions };
const theme = { background: ["#141a2e", "#3b1d5c"], text: "#ffffff", accent: "#ffd60a", ...(named.theme || {}), ...(spec.theme || {}) };
if (!Array.isArray(theme.background)) theme.background = [theme.background, theme.background];
const captionSet = { style: "karaoke", position: "bottom", uppercase: false, ...(spec.captions || {}) };

// What each picture or clip is: kind, size, length.
const probe = (file) => {
  const r = spawnSync("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height,duration:stream_side_data=rotation:format=duration", "-of", "json", file], { encoding: "utf8" });
  try {
    const j = JSON.parse(r.stdout), st = j.streams[0];
    const turned = Math.abs(Number(st.side_data_list?.[0]?.rotation || 0)) % 180 === 90;
    return { width: turned ? st.height : st.width, height: turned ? st.width : st.height, seconds: Number(st.duration || j.format?.duration || 0) };
  } catch { return null; }
};
const media = {};
for (const s of spec.scenes) {
  if (!s.media) continue;
  const file = mediaPath(s.media, base);
  if (pending && s.art && !existsSync(file)) { media[s.id] = { kind: "image", source: file, waiting: true }; continue; }
  const info = probe(file);
  if (!info?.width) die(`Scene "${s.id}": ${s.media} could not be read as a picture or a video.`);
  media[s.id] = { kind: kindOf(file), source: file, start: Number(s.mediaStart || 0), end: s.mediaEnd, ...info };
  if (s.clipSound && !/audio/.test(spawnSync("ffprobe", ["-v", "error", "-select_streams", "a:0", "-show_entries", "stream=codec_type", "-of", "csv=p=0", file], { encoding: "utf8" }).stdout || "")) die(`Scene "${s.id}": clipSound keeps the clip's own sound, but ${s.media} has no sound.`);
}

// A split scene's second picture or clip.
const media2 = {};
for (const s of spec.scenes) {
  if (!s.split || !s.media) continue;
  const file = mediaPath(s.split.media, base), info = probe(file);
  if (!info?.width) die(`Scene "${s.id}": ${s.split.media} could not be read as a picture or a video.`);
  media2[s.id] = { kind: kindOf(file), source: file, start: Number(s.split.mediaStart || 0), ...info };
}
// The motion graphics a scene carries, in words, for the plan.
const some = (n, one) => `${n} ${one}${n === 1 ? "" : "s"}`;
const graphicsOf = (s) => {
  const list = [s.callouts.length ? some(s.callouts.length, "callout") : null, s.lowerThird ? "a lower third" : null, s.step ? `step ${s.step.n}${s.step.of ? ` of ${s.step.of}` : ""}` : null, s.stat ? "a counting number" : null, s.quote ? "a quote" : null, s.chart ? `a ${s.chart.type} chart of ${s.chart.values.length}` : null, s.diagram ? `a diagram of ${s.diagram.steps.length} steps` : null, s.code ? `${s.code.lines.length} lines of code` : null, s.cta ? `a ${s.cta.kind} button` : null, s.icons.length ? some(s.icons.length, "icon") : null, s.split ? `a second picture (${s.split.layout})` : null].filter(Boolean);
  return list.length ? `, with ${list.join(", ")}` : "";
};

// Before listening, a clip of someone talking is planned at the length of its stretch.
const planned = () => Object.fromEntries(spec.scenes.filter((s) => s.speech && media[s.id] && !media[s.id].waiting).map((s) => { const m = media[s.id]; return [s.id, { ms: Math.round((Math.min(m.end ?? m.seconds, m.seconds) - m.start) * 1000), words: [] }]; }));
const report = (timeline) => {
  let { ask, note } = shortfalls(spec, timeline, media);
  // One scene alone is short by design.
  if (args.scene) ask = ask.filter((a) => !/^The reel is only/.test(a));
  for (const a of ask) console.log(`ASK THE USER: ${a}`);
  for (const n of note) console.log(`note: ${n}`);
  return ask.length;
};

if (args.prompts) {
  const timeline = buildTimeline(spec, planned());
  const list = artPrompts({ ...spec, art: { ...(spec.art || {}), base } }, timeline);
  if (!list.length) die('No scene asks for a picture. Give a scene "art" (what its picture shows) and "media" (where it will be saved), and the reel "art": { "style": "..." }.', 2);
  const sheet = resolve(typeof args.prompts === "string" ? args.prompts : join(base, `${name}-prompts.md`));
  const rel = (f) => f.replace(/\\/g, "/");
  const md = [`# Picture prompts for "${spec.title || name}"`, "",
    `${list.length} picture${list.length === 1 ? "" : "s"} to make, all in one style. Paste each prompt into an image maker, pick the result you like, and save it under the name given, beside the reel file. Then make the reel.`, "",
    `**The one style line** (it is already inside every prompt): ${spec.art.style.trim()}`, "",
    ...(Object.keys(spec.art.subjects || {}).length ? ["**Who and what returns** (described the same way every time):", ...Object.entries(spec.art.subjects).map(([k, v]) => `- ${k}: ${v}`), ""] : []),
    "If the pictures drift apart in style, make them in one sitting with the same image maker and the same settings, and use the first good picture as a style reference for the rest when the image maker allows it.", "",
    ...list.flatMap((x, i) => [`## ${i + 1}. Scene "${x.id}"${x.made ? " (already made)" : ""}`, "", `Save as: \`${rel(x.saveAs)}\``, "", `Shape: ${x.shape}, at least ${x.need.w} x ${x.need.h} pixels${x.zoom > 1.5 ? ". The camera moves in close on this one: make it as large as the image maker allows" : ""}.`, "", "```text", x.prompt, "```", ""])].join("\n");
  writeFileSync(sheet, md);
  const todo = list.filter((x) => !x.made);
  console.log(`Prompts for ${list.length} picture${list.length === 1 ? "" : "s"} written to ${sheet}`);
  for (const x of list) console.log(`  ${x.made ? "made   " : "to make"}  ${x.id} -> ${rel(x.saveAs)}`);
  console.log(todo.length ? `\n${todo.length} still to make. This tool writes prompts; it makes no pictures.` : "\nEvery picture is made: the reel can be made.");
  process.exit(0);
}

if (args.plan) {
  const timeline = buildTimeline(spec, planned());
  if (brandFrom) console.log(`Brand: ${brandFrom}`);
  console.log(`Plan for "${spec.title || name}": ${timeline.scenes.length} scenes, about ${(timeline.total / 1000).toFixed(0)} seconds (estimated before the voice is made), ${size.name}, ${fps} fps, ${range.toUpperCase()}, ${LANGUAGES[language]} voice, captions: ${CAPTION_STYLES[captionSet.style].name}.`);
  for (const s of timeline.scenes) console.log(`  ${s.id}: ${(s.dur / 1000).toFixed(1)}s, ${s.opener ? "your logo and name" : media[s.id]?.waiting ? "a picture still to be made" : media[s.id] ? `${media[s.id].kind} ${media[s.id].width}x${media[s.id].height}` : "words on colour"}, ${s.motion}, in by ${s.transition}${graphicsOf(s)}`);
  const waiting = spec.scenes.filter((s) => s.art && s.media && !existsSync(mediaPath(s.media, base)));
  if (waiting.length) console.log(`ASK THE USER: ${waiting.length} picture${waiting.length === 1 ? " is" : "s are"} still to be made from the prompts sheet (${waiting.map((s) => s.id).join(", ")}). Write it with --prompts, give it to them, and wait for the pictures.`);
  const n = report(timeline) + (waiting.length ? 1 : 0);
  console.log(n ? `\n${n} thing${n === 1 ? "" : "s"} to ask the user before making the reel.` : "\nNothing is missing: the reel can be made.");
  process.exit(0);
}

mkdirSync(join(work, "media"), { recursive: true });

// Clips of someone talking: each is listened to, so its captions are what was said. A
// tidied clip loses its silences and fillers (a new, shorter clip takes its place), and a
// focused one gets a camera that keeps the speaker's face in the frame.
const wordIndexOf = (placed, word) => wordIndex(placed.map((w) => w.text).join(" "), word);
const heardScenes = {};
const talking = spec.scenes.filter((s) => s.speech || s.focus);
if (talking.length) {
  console.log("\n== listening");
  if (talking.some((s) => s.speech) && !canHear()) die(`Captions from a clip's own speech need the free listening package. Install uv (macOS: brew install uv; Windows: winget install astral-sh.uv; Linux: docs.astral.sh/uv), or: pip install ${HEAR_PACKAGE}`);
  if (talking.some((s) => s.focus) && !canSeeFaces()) die(`"focus": "face" needs the free OpenCV package. Install uv, or: pip install ${FACES_PACKAGE}`);
  for (const s of talking) {
    const m = media[s.id];
    let start = m.start, end = Math.min(m.end ?? m.seconds, m.seconds);
    if (s.speech) {
      const opts = typeof s.speech === "object" ? s.speech : {};
      const heard = hear(m.source, work, { model: opts.model || spec.hear?.model || "small", language: opts.language || hearLanguage(language) });
      if (!heard) die(`Scene "${s.id}": ${s.media} could not be listened to.`);
      let said = wordsIn(heard, start, end), placed;
      if (!said.length) die(`Scene "${s.id}": no speech was heard in ${s.media} between ${start.toFixed(1)}s and ${end.toFixed(1)}s. Check "mediaStart" and "mediaEnd", or leave out "speech".`);
      if (s.tidy) {
        const t = typeof s.tidy === "object" ? s.tidy : {}, fillers = t.fillers !== false;
        const ranges = keepRanges(said, { start, end, gap: t.gap ?? 0.6, fillers });
        const kept = keptSeconds(ranges), saved = end - start - kept;
        if (ranges.length && saved >= 0.3) {
          const cut = join(work, "media", `tidy-${s.id}.mp4`);
          if (!cutClip(m.source, ranges, cut)) die(`Scene "${s.id}": the tidied clip could not be made.`);
          placed = placeWords(said, ranges, { fillers });
          Object.assign(m, { original: m.original || m.source, source: cut, start: 0, end: undefined, ...probe(cut), tidied: { from: +(end - start).toFixed(2), to: +kept.toFixed(2), cuts: ranges.length - 1 + (ranges[0].start - start > 0.05 ? 1 : 0) } });
          s.mediaStart = 0; delete s.mediaEnd;
          start = 0; end = m.seconds;
          console.log(`  ${s.id}: tidied, ${(saved).toFixed(1)}s of silence${fillers ? " and fillers" : ""} cut (${m.tidied.from}s to ${m.tidied.to}s)`);
        } else console.log(`  ${s.id}: nothing worth tidying (under 0.3s of silence)`);
      }
      placed ||= said.map((w) => ({ text: w.text, ms: Math.max(0, Math.round((w.start - start) * 1000)) }));
      heardScenes[s.id] = { id: s.id, ms: Math.round((end - start) * 1000), words: placed, heardLanguage: heard.language };
      for (const x of [...(s.callouts || []), ...(s.icons || []), s.lowerThird, typeof s.cta === "object" ? s.cta : null].filter((x) => x?.on)) {
        if (wordIndexOf(placed, x.on) < 0) die(`Scene "${s.id}": "on": "${x.on}" is not a word heard in this clip. Heard: ${placed.map((w) => w.text).join(" ").slice(0, 200)}`);
      }
      console.log(`  ${s.id}: ${placed.length} words heard (${heard.language})`);
    }
    if (s.focus === "face") {
      const found = findFaces(m.source, work, start, end);
      if (found?.failed) die(`Scene "${s.id}": the face finder could not run (${found.failed}). Leave out "focus" to make the reel without it.`);
      const cam = faceCamera(found, start, end);
      if (cam) { s.camera = cam; console.log(`  ${s.id}: face kept in frame${cam.from === cam.to ? "" : ", following it across"}`); }
      else console.log(`  ${s.id}: no face found often enough; the picture stays centred`);
      m.focus = cam ? "face" : "none";
    }
  }
}
const ffq0 = (argv) => { const r = spawnSync("ffmpeg", ["-y", "-loglevel", "error", ...argv], { stdio: ["ignore", "inherit", "inherit"] }); if (r.status !== 0) die("ffmpeg could not prepare a sound (see above)."); };
const step = (label, cmd, argv, opts = {}) => {
  console.log(`\n== ${label}`);
  const r = spawnSync(cmd, argv, { stdio: "inherit", ...opts });
  if (r.status !== 0) die(`\n${label} failed. Fix it and run again; no reel was delivered.`, r.status || 1);
};

// Voice. On a Mac a natural on-device voice when there is one; otherwise, and
// for Hindi, a free neural voice. "offline": true keeps everything on the Mac.
// A reel may have several speakers, each a voice of its own; scenes that name none use the reel's voice.
const spoken = spec.scenes.filter((s) => s.say && !s.voice).map((s) => ({ id: s.id, say: s.say, speaker: s.speaker || "" }));
let narration = {};
if (spoken.length) {
  if (spec.offline && process.platform !== "darwin") die('"offline": true needs a Mac for now: on Windows and Linux the voice is the free neural one, which needs internet.');
  const groups = new Map();
  for (const s of spoken) {
    const who = s.speaker ? spec.speakers[s.speaker] : null;
    // Nobody chose a voice: a deep male one, slow and a little low. A named voice keeps its own pitch.
    const rate = spec.rate ?? VOICE_DEFAULT.rate;
    const set = who ? (typeof who === "string" ? { voice: who, rate, pitch: spec.pitch ?? 0 } : { voice: who.voice, rate: who.rate ?? rate, pitch: who.pitch ?? spec.pitch ?? 0 }) : { voice: spec.voice, rate, pitch: spec.pitch ?? (spec.voice ? 0 : VOICE_DEFAULT.pitch) };
    if (!groups.has(s.speaker)) groups.set(s.speaker, { ...set, scenes: [] });
    groups.get(s.speaker).scenes.push({ id: s.id, say: s.say });
  }
  let natural = null, male = null, neural = null;
  const macHasNatural = () => (natural ??= /\S/.test((spawnSync("swift", [join(here, "narrate.swift"), "--voices"], { encoding: "utf8" }).stdout || "").replace(/No natural voice.*/s, "")));
  const macHasMale = () => (male ??= /\S/.test(spawnSync("swift", [join(here, "narrate.swift"), "--male", "en"], { encoding: "utf8" }).stdout || ""));
  const neuralReady = () => (neural ??= has("uv") || spawnSync(has("python3") ? "python3" : "python", ["-c", "import edge_tts"], { stdio: "ignore" }).status === 0);
  const names = [];
  for (const [who, g] of groups) {
    const tag = who ? `-${who}` : "", label = who ? ` (${who})` : "";
    const job = JSON.stringify({ voice: g.voice, rate: g.rate, pitch: g.pitch, language: VOICE_LANGUAGE[language] || language, offline: !!spec.offline, pronounce: spec.pronounce, respell: spec.respell, scenes: g.scenes });
    const jobFile = join(work, `voiced${tag}.json`), kept = join(work, `narration${tag}.json`);
    let made = null;
    // Words that did not change since the last run keep their voice: a revision does not wait for it again.
    if (existsSync(jobFile) && existsSync(kept) && readFileSync(jobFile, "utf8") === job) {
      try { const old = JSON.parse(readFileSync(kept, "utf8")); if (old.scenes.every((r) => existsSync(join(work, r.file)))) made = old; } catch { /* made again below */ }
    }
    if (made) console.log(`\n== voice${label}: the words are unchanged, so the voice from the last run is used`);
    else {
      rmSync(kept, { force: true });
      writeFileSync(jobFile, job);
      const macNatural = process.platform === "darwin" && !/Neural$/.test(g.voice || "") && (g.voice || spec.offline || (language === "en" && macHasNatural() && (macHasMale() || !neuralReady())));
      if (macNatural && !g.voice && !macHasMale()) console.log(`\nnote: no male voice is installed on this Mac${spec.offline ? "" : " and the free neural voices are not set up"}, so the Mac's own voice is used. For the deep male default, ${spec.offline ? 'drop "offline"' : "run the setup"}, or install a male Siri voice in System Settings.`);
      if (macNatural) step(`voice${label} (on this Mac)`, "swift", [join(here, "narrate.swift"), jobFile, work]);
      else { const [cmd, argv] = edge([jobFile, work]); step(`voice${label} (neural)`, cmd, argv); }
      made = JSON.parse(readFileSync(join(work, "narration.json"), "utf8"));
      writeFileSync(kept, JSON.stringify(made));
    }
    for (const row of made.scenes) narration[row.id] = row;
    names.push(made.voiceName || made.voice);
    if (!narration.voice) narration.voice = made.voice;
  }
  narration.voices = [...new Set(names)];
  if (narration.voices.length > 1) narration.voice = narration.voices.join(" and ");
  // A voice that reports fewer word marks than there are words still gets every word a time.
  for (const s of spoken) {
    const row = narration[s.id], tokens = s.say.trim().split(/\s+/);
    if (row.words.length !== tokens.length) row.words = tokens.map((text, i) => ({ text, ms: Math.round((i / tokens.length) * Math.max(200, row.ms - 200)) }));
    else row.words = row.words.map((w, i) => ({ text: tokens[i], ms: w.ms }));
  }
}

// The person's own recordings: quiet trimmed from both ends, brought to one level, and
// their words given times (a recording has no word marks of its own).
const level = (file) => { const e = spawnSync("ffmpeg", ["-hide_banner", "-nostats", "-i", file, "-vn", "-af", "volumedetect", "-f", "null", "-"], { encoding: "utf8" }).stderr || ""; return { mean: Number((e.match(/mean_volume:\s*(-?[\d.]+)/) || [])[1]), peak: Number((e.match(/max_volume:\s*(-?[\d.]+)/) || [])[1]) }; };
const gainTo = (file, target) => { const { mean, peak } = level(file); return Number.isFinite(mean) && Number.isFinite(peak) ? Math.min(target - mean, -1 - peak) : 0; };
const seconds = (file) => Number(spawnSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file], { encoding: "utf8" }).stdout) || 0;
// Background noise (hum, hiss, fan, traffic) taken out of a recording: a low cut, spectral
// noise reduction set to the noise level measured in the recording and following it as it
// changes, then a soft gate that lowers what is left between words. 0.6 is a moderate clean-up.
const denoiseOf = (s) => { const v = s.denoise ?? spec.denoise; return v === true ? 0.6 : typeof v === "number" ? v : 0; };
const cleanFilter = (k, floor) => {
  if (!(k > 0)) return "";
  const nf = Math.round(Math.min(-20, Math.max(-80, Number.isFinite(floor) ? floor : -50)));
  const gate = k >= 0.3 ? `,agate=threshold=${Math.pow(10, (nf + 8) / 20).toFixed(4)}:ratio=3:range=${(1 - 0.9 * k).toFixed(2)}:attack=8:release=180` : "";
  return `highpass=f=80,afftdn=nr=${Math.round(8 + 24 * k)}:nf=${nf}:tn=1${gate},`;
};
// The level of the quiet between words, before and after cleaning: the proof it worked.
const noiseFloor = (file, from, len, filter = "") => Number(((spawnSync("ffmpeg", ["-hide_banner", "-nostats", ...(from ? ["-ss", String(from)] : []), ...(len ? ["-t", String(len)] : []), "-i", file, "-vn", "-af", `${filter}astats=measure_overall=Noise_floor:measure_perchannel=none`, "-f", "null", "-"], { encoding: "utf8" }).stderr || "").match(/Noise floor dB:\s*(-?[\d.]+|-inf)/) || [])[1]);
const cleaned = [];
const own = spec.scenes.filter((s) => s.voice);
if (own.length) console.log("\n== your recordings");
for (const sc of own) {
  const source = mediaPath(sc.voice, base), length = seconds(source);
  if (!length) die(`Scene "${sc.id}": ${sc.voice} could not be read as sound.`);
  const quiet = [...(spawnSync("ffmpeg", ["-hide_banner", "-nostats", "-i", source, "-vn", "-af", "silencedetect=noise=-42dB:d=0.12", "-f", "null", "-"], { encoding: "utf8" }).stderr || "").matchAll(/silence_start: (-?[\d.]+)(?:[\s\S]*?silence_end: ([\d.]+))?/g)].map((m) => [Number(m[1]), m[2] === undefined ? length : Number(m[2])]);
  const lead = quiet.length && quiet[0][0] <= 0.05 ? Math.max(0, quiet[0][1] - 0.06) : 0;
  const tail = quiet.length && quiet.at(-1)[1] >= length - 0.05 && quiet.at(-1)[0] > lead ? Math.min(length, quiet.at(-1)[0] + 0.12) : length;
  if (tail - lead < 0.3) die(`Scene "${sc.id}": ${sc.voice} is silent, or nearly so.`);
  const file = `own-${sc.id}.wav`;
  const k = denoiseOf(sc);
  const floor = k ? noiseFloor(source, lead, tail - lead) : null;
  if (k) { const before = floor, after = noiseFloor(source, lead, tail - lead, cleanFilter(k, floor)); cleaned.push({ id: sc.id, what: "your recording", before, after }); console.log(`  ${sc.id}: background noise ${before.toFixed(0)} dB, cleaned to ${after.toFixed(0)} dB`); }
  ffq0(["-i", source, "-vn", "-af", `${cleanFilter(k, floor)}atrim=${lead.toFixed(3)}:${tail.toFixed(3)},asetpts=PTS-STARTPTS,volume=${gainTo(source, -20).toFixed(1)}dB,afade=t=in:d=0.02,areverse,afade=t=in:d=0.04,areverse`, "-ar", "48000", "-ac", "2", join(work, file)]);
  const ms = Math.round((tail - lead) * 1000);
  // Times the person gave are counted from the start of their file; the trimmed lead is taken off.
  const starts = sc.lineStarts?.map((t) => Math.max(0, t - lead));
  narration[sc.id] = { id: sc.id, file, ms, words: sc.say ? spreadWords(sc.say, ms, starts) : [] };
  console.log(`  ${sc.id}: ${(ms / 1000).toFixed(1)}s of ${length.toFixed(1)}s kept${sc.say ? `, captions ${starts ? "at the times given" : "spread by length"}` : ", no captions (no \"say\")"}`);
}
if (own.length && !narration.voice) narration.voice = "your own recording";
Object.assign(narration, heardScenes);
if (Object.keys(heardScenes).length && !narration.voice) narration.voice = "the clips' own speech";

// The music's beat: how loud each instant is, where that rises sharply (an onset), and the
// steady spacing and starting point that catch the most onsets. Nothing is found in music
// with no steady pulse, and then scene changes follow the voice as before.
function findBeat(file) {
  const r = spawnSync("ffmpeg", ["-v", "error", "-i", file, "-t", "120", "-vn", "-ac", "1", "-ar", "11025", "-f", "s16le", "-"], { maxBuffer: 1 << 26 });
  if (r.status !== 0 || !r.stdout || r.stdout.length < 11025 * 2 * 4) return null;
  const hop = 128, rate = 11025 / hop, n = Math.floor(r.stdout.length / 2 / hop);
  const loud = new Float64Array(n);
  for (let i = 0; i < n; i++) { let e = 0; for (let k = 0; k < hop; k++) { const v = r.stdout.readInt16LE((i * hop + k) * 2) / 32768; e += v * v; } loud[i] = Math.log10(1e-4 + e / hop); }
  const rise = new Float64Array(n);
  for (let i = 1; i < n; i++) rise[i] = Math.max(0, loud[i] - loud[i - 1]);
  const onset = new Float64Array(n);
  for (let i = 1; i < n - 1; i++) onset[i] = 0.25 * rise[i - 1] + 0.5 * rise[i] + 0.25 * rise[i + 1];
  const mean = onset.reduce((a, b) => a + b, 0) / n;
  if (!(mean > 0)) return null;
  const at = (x) => { const i = Math.floor(x), part = x - i; return i + 1 < n ? onset[i] * (1 - part) + onset[i + 1] * part : 0; };
  const score = (P, ph) => { let sum = 0, c = 0; for (let x = ph; x < n - 1; x += P) { sum += at(x); c++; } return c ? sum / c : 0; };
  let best = { score: 0 };
  // From 70 to 180 beats a minute, every spacing and every starting point.
  for (let P = (rate * 60) / 180; P <= (rate * 60) / 70; P += 0.02) for (let ph = 0; ph < P; ph += 1) { const s = score(P, ph); if (s > best.score) best = { P, ph, score: s }; }
  if (!best.P) return null;
  for (let P = best.P - 0.02; P <= best.P + 0.02; P += 0.002) for (let ph = Math.max(0, best.ph - 1); ph <= best.ph + 1; ph += 0.1) { const s = score(P, ph); if (s > best.score) best = { P, ph, score: s }; }
  // A pulse twice as fast that is nearly as strong is the one a listener taps to.
  const half = best.P / 2;
  if (half >= (rate * 60) / 180 && score(half, best.ph % half) > best.score * 0.85) best = { P: half, ph: best.ph % half, score: score(half, best.ph % half) };
  const strength = best.score / mean;
  if (strength < 2.2) return { weak: true, strength };
  return { bpm: Math.round((60 * rate) / best.P), first: (best.ph / rate) * 1000, every: (best.P / rate) * 1000, until: (n / rate) * 1000, strength };
}
let beat = null;
if (spec.music?.file && spec.music.beat) {
  console.log("\n== beat");
  const found = findBeat(mediaPath(spec.music.file, base));
  if (found && !found.weak) { beat = found; console.log(`  ${beat.bpm} beats a minute: each scene is held a moment longer so the next one arrives on a beat`); }
  else console.log("  note: no steady beat was found in this music, so scene changes follow the voice.");
}
const timeline = buildTimeline(spec, narration, beat);
const captions = buildCaptions(timeline, captionSet.style);
console.log(`\n== plan\n${timeline.scenes.length} scenes, ${(timeline.total / 1000).toFixed(1)} seconds, ${size.name}, ${fps} fps, ${range.toUpperCase()}`);
const asks = report(timeline);

// Pictures and clips, made ready: stills resized once, clips cut into frames.
console.log("\n== pictures and clips");
const ffq = (argv, opts = {}) => { const r = spawnSync("ffmpeg", ["-y", "-loglevel", "error", ...argv], { stdio: ["ignore", "inherit", "inherit"], ...opts }); if (r.status !== 0) die("ffmpeg could not prepare a picture or clip (see above)."); };
const cap = Math.round(Math.max(size.W, size.H) * 1.3);
timeline.scenes.forEach((s, i) => {
  const m = media[s.id];
  if (!m) return;
  const tag = String(i + 1).padStart(2, "0");
  const scale = `scale='min(${cap},iw)':'min(${cap},ih)':force_original_aspect_ratio=decrease:flags=lanczos`;
  const m2 = s.split ? media2[s.id] : null;
  if (m2?.kind === "image") {
    ffq(["-i", m2.source, "-frames:v", "1", "-vf", scale, "-q:v", "2", join(work, "media", `${tag}b.jpg`)]);
    s.split.media = { kind: "image", file: `${tag}b.jpg` };
  } else if (m2) {
    const dir = join(work, "media", `${tag}b`);
    rmSync(dir, { recursive: true, force: true }); mkdirSync(dir);
    ffq(["-ss", String(m2.start), "-i", m2.source, "-t", ((s.dur + Math.max(TRANSITION_MS, timeline.scenes[i + 1]?.transitionMs || 0) + 200) / 1000).toFixed(3), "-an", "-vf", `fps=${fps},${scale}`, "-q:v", "3", join(dir, "%05d.jpg")]);
    const n = readdirSync(dir).length;
    if (!n) die(`Scene "${s.id}": no frames could be read from ${basename(m2.source)}.`);
    s.split.media = { kind: "video", dir: `${tag}b`, frames: n };
  }
  if (m.kind === "image") {
    ffq(["-i", m.source, "-frames:v", "1", "-vf", scale, "-q:v", "2", join(work, "media", `${tag}.jpg`)]);
    s.media = { kind: "image", file: `${tag}.jpg` };
  } else {
    const dir = join(work, "media", tag);
    rmSync(dir, { recursive: true, force: true }); mkdirSync(dir);
    const seconds = (s.dur + Math.max(TRANSITION_MS, timeline.scenes[i + 1]?.transitionMs || 0) + 200) / 1000;
    // From where the clip starts to where it is cut, slowed or sped up as asked.
    ffq(["-ss", String(m.start), ...(m.end !== undefined ? ["-to", String(m.end)] : []), "-i", m.source, "-t", seconds.toFixed(3), "-an", "-vf", `${s.speed !== 1 ? `setpts=PTS/${s.speed},` : ""}fps=${fps},${scale}`, "-q:v", "3", join(dir, "%05d.jpg")]);
    const frames = readdirSync(dir).length;
    if (!frames) die(`Scene "${s.id}": no frames could be read from ${basename(m.source)}.`);
    s.media = { kind: "video", dir: tag, frames };
  }
  console.log(`  ${s.id}: ${m.kind} ${m.width}x${m.height}${s.media.frames ? `, ${s.media.frames} frames` : ""}`);
});

// The picture: every frame drawn in a browser, piped to the encoder.
const frames = Math.ceil((timeline.total / 1000) * fps);
const look = lookOf(spec);
const FONTS = [["Judson", "Judson-Regular.ttf", "400", "normal"], ["Judson", "Judson-Bold.ttf", "700", "normal"], ["Judson", "Judson-Italic.ttf", "400", "italic"], ["Tiro Devanagari Sanskrit", "TiroDevanagariSanskrit-Regular.ttf", "400", "normal"], ["Tiro Devanagari Sanskrit", "TiroDevanagariSanskrit-Italic.ttf", "400", "italic"]].map(([family, file, weight, style]) => ({ family, file, weight, style }));
// The channel's marks: a logo and a handle in a corner of every frame, and on the end card.
let logoFile = null;
if (spec.logo) { ffq(["-i", mediaPath(spec.logo, base), "-frames:v", "1", "-vf", "scale='min(800,iw)':-2:flags=lanczos", join(work, "media", "logo.png")]); logoFile = "logo.png"; }
const marked = spec.watermark !== false && (logoFile || spec.handle);
const brand = { logo: logoFile, handle: spec.handle || null, watermark: marked ? { position: "top-left", opacity: 0.9, ...(spec.watermark || {}) } : null };
const page = { W: size.W, H: size.H, fps, total: timeline.total, theme, brand, cover: spec.cover?.text ? spec.cover : null, effects: look.effects, type: look.type, fonts: FONTS, captions: captionSet, progress: !!spec.progress, safe: SAFE_ZONES, scenes: timeline.scenes, captionList: captions };
const server = createServer((req, res) => {
  const path = decodeURIComponent(req.url.split("?")[0]);
  if (path === "/") return res.writeHead(200, { "content-type": "text/html" }).end('<!doctype html><meta charset="utf-8"><body style="margin:0;background:#000"><canvas id="c"></canvas><script type="module" src="/page.js"></script>');
  if (path === "/page.js") return res.writeHead(200, { "content-type": "text/javascript" }).end(readFileSync(join(here, "lib", "page.js")));
  const font = FONTS.find((f) => path === "/fonts/" + f.file);
  if (font) return res.writeHead(200, { "content-type": "font/ttf" }).end(readFileSync(join(here, "..", "assets", "fonts", font.file)));
  if (path === "/timeline.json") return res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(page));
  const file = normalize(join(work, path));
  if (!file.startsWith(join(work, "media") + sep) || !existsSync(file)) return res.writeHead(404).end();
  res.writeHead(200, { "content-type": /\.png$/i.test(file) ? "image/png" : "image/jpeg" });
  createReadStream(file).pipe(res);
});
server.listen(0, "127.0.0.1");
await once(server, "listening");
// A range Windows does not reserve for itself.
const port = 9800 + Math.floor(Math.random() * 150);
const profile = join(work, "profile");
console.log("\n== picture");
const child = await launch({ port, profile, headless: true, size: { width: size.W, height: size.H } });
const cdp = await connect(port);
await cdp.send("Page.enable");
await cdp.send("Page.navigate", { url: `http://127.0.0.1:${server.address().port}/` });
let ready = false;
for (let i = 0; i < 400 && !ready; i++) { ready = await cdp.evaluate("window.ready === true").catch(() => false); if (!ready) await new Promise((r) => setTimeout(r, 50)); }
if (!ready) { await shutdown(cdp, child, profile); die("The drawing page did not start."); }
// Every script the reel shows needs a typeface: the language's own, and any other that a scene's words are written in
// (a title may be in another script than the voice, such as an English or Hindi title on a Tamil reel).
const shown = spec.scenes.map((s) => `${s.say || ""} ${s.text || ""}`).join(" ");
for (const script of Object.values(SCRIPTS).filter((sc) => sc === SCRIPTS[language] || sc.test.test(shown))) {
  if (!(await cdp.evaluate(`window.scriptOk(${JSON.stringify(script.sample[0])}, ${JSON.stringify(script.sample[1])})`))) { await shutdown(cdp, child, profile); die(`This computer has no typeface for ${script.name}, so those words would show as empty boxes. Install one (Linux: apt install fonts-noto-core; or download Noto Sans ${script.name}) and run again.`); }
}
// An emoji needs a typeface that has it, as any script does.
for (const e of new Set(timeline.scenes.flatMap((sc) => sc.icons.map((o) => o.emoji).filter(Boolean)))) {
  if (!(await cdp.evaluate(`window.emojiOk(${JSON.stringify(e)})`))) { await shutdown(cdp, child, profile); die(`This computer cannot draw the emoji ${e}, so it would show as an empty box. Use one of the built-in icons instead ("icon": "heart", "star", "fire" and others), or install an emoji typeface (Linux: apt install fonts-noto-color-emoji).`); }
}
const captionFit = await cdp.evaluate("window.captionFit()");
// Proof that each motion graphic is on the picture, and that on a vertical reel nothing
// sits where the apps draw their own buttons.
const graphicsProof = timeline.scenes.some((sc) => graphicsOf(sc)) ? await cdp.evaluate("window.graphicsProof()", { awaitPromise: true }) : [];
const safeProof = size.shape === "9:16" && spec.safeZones !== false ? await cdp.evaluate("window.safeProof()", { awaitPromise: true }) : null;
// Proof that the look is in the picture, measured on a frame from the middle of the reel.
const styled = look.effects.glow > 0 || look.effects.vignette > 0 || look.effects.grain > 0 || look.effects.grade !== "none" || look.effects.particles !== "none";
const lookProof = styled ? await cdp.evaluate(`window.lookProof(${Math.floor((timeline.total / 2000) * fps)})`, { awaitPromise: true }) : null;
const typeOk = await cdp.evaluate("window.typeOk()");
// Proof that the channel's mark is on the picture, measured the same way.
const firstReal = timeline.scenes.find((s) => !s.opener && !s.endCard) || timeline.scenes[0];
const markAt = Math.floor(((firstReal.start + firstReal.dur / 2) / 1000) * fps);
const markProof = brand.watermark && !firstReal.endCard && !firstReal.opener ? await cdp.evaluate(`window.markProof(${markAt})`, { awaitPromise: true }) : null;

const silent = join(work, "picture.mp4");
const input = ["-y", "-loglevel", "error", "-f", "image2pipe", "-framerate", String(fps), "-c:v", "mjpeg", "-i", "-"];
let encode;
if (range === "hdr") {
  // Standard pictures placed in HLG (BT.2020, 10-bit HEVC) through a colour table.
  writeFileSync(join(work, "hlg.cube"), hlgCube());
  encode = ["-vf", "format=gbrp16le,lut3d=hlg.cube:interp=tetrahedral,scale=out_color_matrix=bt2020:out_range=tv,format=yuv420p10le",
    "-c:v", "libx265", "-preset", "medium", "-crf", "19", "-tag:v", "hvc1", "-pix_fmt", "yuv420p10le",
    "-x265-params", "colorprim=bt2020:transfer=arib-std-b67:colormatrix=bt2020nc:range=limited:log-level=error",
    "-color_primaries", "bt2020", "-color_trc", "arib-std-b67", "-colorspace", "bt2020nc", "-color_range", "tv"];
} else {
  encode = ["-vf", "scale=in_range=pc:out_range=tv:out_color_matrix=bt709,format=yuv420p,setparams=color_primaries=bt709:color_trc=bt709:colorspace=bt709:range=tv",
    "-c:v", "libx264", "-preset", spec.draft ? "veryfast" : "medium", "-crf", spec.draft ? "27" : "17", "-profile:v", "high", "-pix_fmt", "yuv420p",
    "-x264-params", "colorprim=bt709:transfer=bt709:colormatrix=bt709",
    "-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709", "-color_range", "tv"];
}
// Film grain is detail to an encoder, and would multiply the file's size: with grain on, the rate is capped.
if (look.effects.grain > 0) { const cap = Math.round((Math.min(size.W, size.H) > 1080 ? 16 : 9) * (fps > 30 ? 1.4 : 1)); encode.push("-maxrate", `${cap}M`, "-bufsize", `${cap * 2}M`); }
const ffmpeg = spawn("ffmpeg", [...input, ...encode, "-r", String(fps), "-movflags", "+faststart", silent], { stdio: ["pipe", "inherit", "inherit"], cwd: work });
const done = once(ffmpeg, "close");
let cover = null;
const coverAt = Math.min(frames - 1, Math.round(fps * (firstReal.start / 1000 + Math.min(1.6, firstReal.dur / 1000 * 0.75))));
for (let i = 0; i < frames; i++) {
  const url = await cdp.evaluate(`render(${i})`);
  const jpg = Buffer.from(url.slice(url.indexOf(",") + 1), "base64");
  if (i === coverAt) cover = jpg;
  if (!ffmpeg.stdin.write(jpg)) await once(ffmpeg.stdin, "drain");
  if (i % (fps * 5) === 0) console.log(`  ${Math.round((i / frames) * 100)}%`);
}
ffmpeg.stdin.end();
// A designed cover: one picture from the reel under a large title, in place of a plain frame.
if (page.cover) { const url = await cdp.evaluate("window.cover()", { awaitPromise: true }); cover = Buffer.from(url.slice(url.indexOf(",") + 1), "base64"); }
const [code] = await done;
await shutdown(cdp, child, profile);
server.close();
if (code !== 0) die(range === "hdr" ? "The HDR picture could not be encoded. This ffmpeg may lack libx265 or the lut3d filter; try --range sdr." : "The picture could not be encoded.");

// The sound: each scene's voice at its moment, music under it, at broadcast loudness for phones.
console.log("\n== sound");
const total = (timeline.total / 1000).toFixed(3);
const inputs = [], chain = [], voices = [];
const count = () => inputs.filter((x) => x === "-i").length;
timeline.scenes.filter((s) => s.audio).forEach((s) => {
  const n = count();
  inputs.push("-i", join(work, s.audio));
  chain.push(`[${n}:a]aresample=48000,aformat=channel_layouts=stereo,adelay=${s.voiceAt}:all=1[v${n}]`);
  voices.push(`[v${n}]`);
});
// A clip's own sound, when the scene keeps it: cut and paced as the picture is, at the
// level of the voices, and in the voice's place so the music dips under it too.
const clipSounds = [];
timeline.scenes.filter((s) => s.clipSound && media[s.id]?.kind === "video").forEach((s) => {
  const m = media[s.id], n = count(), d = s.dur / 1000;
  const span = Math.min(d * s.speed, (m.end ?? m.seconds) - m.start);
  inputs.push("-ss", String(m.start), "-t", Math.max(0.1, span).toFixed(3), "-i", m.source);
  const tempo = s.speed === 1 ? "" : s.speed > 2 ? `atempo=2,atempo=${(s.speed / 2).toFixed(4)},` : s.speed < 0.5 ? `atempo=0.5,atempo=${(s.speed / 0.5).toFixed(4)},` : `atempo=${s.speed},`;
  const k = denoiseOf(spec.scenes.find((x) => x.id === s.id) || {});
  const floor = k ? noiseFloor(m.source, m.start, span) : null;
  if (k) { const before = floor, after = noiseFloor(m.source, m.start, span, cleanFilter(k, floor)); cleaned.push({ id: s.id, what: "the clip's sound", before, after }); console.log(`  ${s.id}: clip's background noise ${before.toFixed(0)} dB, cleaned to ${after.toFixed(0)} dB`); }
  chain.push(`[${n}:a]aresample=48000,aformat=channel_layouts=stereo,${cleanFilter(k, floor)}${tempo}volume=${gainTo(m.source, -20).toFixed(1)}dB,volume=${s.clipSound},afade=t=in:d=0.12,afade=t=out:st=${Math.max(0, span / s.speed - 0.2).toFixed(2)}:d=0.2,adelay=${s.start}:all=1[c${n}]`);
  voices.push(`[c${n}]`);
  clipSounds.push({ id: s.id, at: s.start, volume: s.clipSound });
  console.log(`  clip sound: ${s.id} at ${(s.start / 1000).toFixed(1)}s${s.speed !== 1 ? `, at ${s.speed} times its speed` : ""}`);
});
const sil = count();
inputs.push("-f", "lavfi", "-t", total, "-i", "anullsrc=r=48000:cl=stereo");
voices.push(`[${sil}:a]`);
chain.push(`${voices.join("")}amix=inputs=${voices.length}:normalize=0:duration=longest[voice]`);
let last = "[voice]";
if (spec.music?.file) {
  const n = count();
  inputs.push("-stream_loop", "-1", "-i", mediaPath(spec.music.file, base));
  const vol = Math.min(1, Math.max(0, Number(spec.music.volume ?? 0.22)));
  // The music dips under the voice and fades out with the reel.
  chain.push(`[${n}:a]aresample=48000,aformat=channel_layouts=stereo,volume=${vol},atrim=0:${total},afade=t=in:d=0.6,afade=t=out:st=${Math.max(0, timeline.total / 1000 - 1.2).toFixed(2)}:d=1.2[m0]`);
  chain.push(`[voice]asplit=2[vk][vm]`, `[m0][vk]sidechaincompress=threshold=0.03:ratio=8:attack=20:release=350[m1]`, `[vm][m1]amix=inputs=2:normalize=0:duration=first[mix]`);
  last = "[mix]";
}
// Ambient sounds: a bell, a drone, or the person's own file, each at its moment. They
// are not lowered under the voice; place them where the voice is quiet.
const BUILT_IN = {
  bell: { seconds: 6, make: (d) => ["-f", "lavfi", "-i", `aevalsrc='0.5*sin(2*PI*220*t)*exp(-0.6*t)+0.9*sin(2*PI*440*t)*exp(-0.9*t)+0.5*sin(2*PI*528*t)*exp(-1.3*t)+0.35*sin(2*PI*660*t)*exp(-1.6*t)+0.45*sin(2*PI*880*t)*exp(-2.2*t)+0.2*sin(2*PI*1174*t)*exp(-3*t)+0.15*sin(2*PI*1320*t)*exp(-3.6*t)':s=48000:d=${d}`, "-af", `afade=t=in:d=0.004,aecho=0.8:0.7:60|130:0.25|0.15,afade=t=out:st=${Math.max(0, d - 1)}:d=1`] },
  drone: { seconds: 10, make: (d) => ["-f", "lavfi", "-i", `aevalsrc='0.5*sin(2*PI*130.81*t)+0.3*sin(2*PI*130.4*t)+0.35*sin(2*PI*196*t)+0.3*sin(2*PI*261.63*t)+0.12*sin(2*PI*392.5*t)':s=48000:d=${d}`, "-af", `tremolo=f=0.35:d=0.3,lowpass=f=1800,afade=t=in:d=${Math.min(2, d / 3)},afade=t=out:st=${Math.max(0, d - Math.min(2.5, d / 3))}:d=${Math.min(2.5, d / 3)}`] },
  // Short effects, all made here from tones and noise: nothing downloaded, nothing to credit.
  // A whoosh is noise that rises and falls while it crosses from left to right.
  whoosh: { seconds: 0.8, make: (d) => ["-f", "lavfi", "-i", `aevalsrc='(random(0)*2-1)*pow(sin(PI*t/${d}),2)*(1-0.7*t/${d})|(random(1)*2-1)*pow(sin(PI*t/${d}),2)*(0.3+0.7*t/${d})':s=48000:d=${d}`, "-af", "highpass=f=350,lowpass=f=4200,equalizer=f=1200:t=q:w=1:g=6"] },
  pop: { seconds: 0.5, make: (d) => ["-f", "lavfi", "-i", `aevalsrc='0.9*sin(2*PI*(380*t+1600*t*t))*exp(-38*t)':s=48000:d=${d}`] },
  click: { seconds: 0.5, make: (d) => ["-f", "lavfi", "-i", `aevalsrc='(random(0)*2-1)*exp(-420*t)+0.5*sin(2*PI*2400*t)*exp(-160*t)':s=48000:d=${d}`, "-af", "highpass=f=1500"] },
  ding: { seconds: 1.8, make: (d) => ["-f", "lavfi", "-i", `aevalsrc='0.6*sin(2*PI*1318.5*t)*exp(-2.6*t)+0.3*sin(2*PI*2637*t)*exp(-4.5*t)+0.15*sin(2*PI*3955*t)*exp(-7*t)':s=48000:d=${d}`, "-af", "afade=t=in:d=0.004"] },
  rise: { seconds: 2, make: (d) => ["-f", "lavfi", "-i", `aevalsrc='(0.45*sin(2*PI*(160*t+260*t*t/${d})*1)+0.35*(random(0)*2-1))*pow(t/${d},2)':s=48000:d=${d}`, "-af", `lowpass=f=5000,afade=t=out:st=${Math.max(0, d - 0.06).toFixed(2)}:d=0.06`] },
  boom: { seconds: 1.6, make: (d) => ["-f", "lavfi", "-i", `aevalsrc='0.95*sin(2*PI*(62*t-9*t*t))*exp(-2.8*t)+0.35*(random(0)*2-1)*exp(-26*t)':s=48000:d=${d}`, "-af", "lowpass=f=900"] },
  tick: { seconds: 3, make: (d) => ["-f", "lavfi", "-i", `aevalsrc='(random(0)*2-1)*exp(-380*mod(t,0.5))*(0.6+0.4*(mod(floor(t*2),2)))':s=48000:d=${d}`, "-af", "highpass=f=2500"] },
  typing: { seconds: 3, make: (d) => ["-f", "lavfi", "-i", `aevalsrc='(random(0)*2-1)*exp(-300*mod(t,0.105+0.035*sin(41*floor(t/0.12))))*(0.5+0.5*abs(sin(17*floor(t*8))))':s=48000:d=${d}`, "-af", "highpass=f=1200,lowpass=f=7000"] },
};
const placed = [];
// "transitionSounds": a soft whoosh as each moving transition crosses, centred on it.
const sounds = [...(spec.sounds || [])];
if (spec.transitionSounds) for (const sc of timeline.scenes.slice(1)) if (MOVING_TRANSITIONS.includes(sc.transition)) sounds.push({ sound: "whoosh", at: (sc.start + sc.transitionMs / 2) / 1000 - 0.4, volume: typeof spec.transitionSounds === "number" ? spec.transitionSounds : 0.35, auto: true });
sounds.forEach((x, k) => {
  const anchor = typeof x.at === "string" ? timeline.scenes.find((sc) => sc.id === x.at).start : x.at * 1000;
  const at = Math.round(Math.min(Math.max(0, anchor + (x.offset || 0) * 1000), Math.max(0, timeline.total - 500)));
  const file = join(work, `sound-${k + 1}.wav`);
  if (x.sound) { const d = x.seconds || BUILT_IN[x.sound].seconds; ffq0([...BUILT_IN[x.sound].make(d), "-ar", "48000", "-ac", "2", file]); }
  else { const src = mediaPath(x.file, base), d = Math.min(x.seconds || 60, seconds(src) || 60); ffq0(["-i", src, "-vn", "-t", String(d), "-af", `afade=t=out:st=${Math.max(0, d - 0.4).toFixed(2)}:d=0.4`, "-ar", "48000", "-ac", "2", file]); }
  const n = count();
  inputs.push("-i", file);
  chain.push(`[${n}:a]volume=${gainTo(file, -22).toFixed(1)}dB,volume=${Math.min(1, x.volume ?? 0.6)},adelay=${at}:all=1[s${n}]`);
  placed.push({ name: x.sound || basename(x.file), at, tag: `[s${n}]`, auto: !!x.auto });
  if (!x.auto) console.log(`  sound: ${x.sound || basename(x.file)} at ${(at / 1000).toFixed(1)}s`);
});
if (spec.transitionSounds) console.log(`  a whoosh on ${sounds.filter((x) => x.auto).length} moving transition${sounds.filter((x) => x.auto).length === 1 ? "" : "s"}`);
if (placed.length) { chain.push(`${last}${placed.map((x) => x.tag).join("")}amix=inputs=${placed.length + 1}:normalize=0:duration=first[amb]`); last = "[amb]"; }
chain.push(`${last}loudnorm=I=-14:TP=-1.5:LRA=11,atrim=0:${total}[out]`);
mkdirSync(dirname(out), { recursive: true });
step("mix", "ffmpeg", ["-y", "-loglevel", "error", ...inputs, "-i", silent, "-filter_complex", chain.join(";"), "-map", `${inputs.filter((x) => x === "-i").length}:v`, "-map", "[out]", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-t", total, "-movflags", "+faststart", ...(range === "hdr" ? ["-tag:v", "hvc1"] : []), out]);

const beside = (suffix) => out.replace(/\.mp4$/i, "") + suffix;
// Borrowed pictures, clips and music carry their credit (find.mjs records it beside each file).
const borrowed = [];
for (const file of [...Object.values(media).map((m) => m.original || m.source), ...Object.values(media2).map((m) => m.source), ...(spec.music?.file ? [mediaPath(spec.music.file, base)] : [])]) {
  const book = join(dirname(file), "credits.json");
  if (!existsSync(book)) continue;
  let entry = null;
  try { entry = JSON.parse(readFileSync(book, "utf8"))[basename(file)]; } catch { /* an unreadable credits file credits nothing */ }
  if (entry && !borrowed.some((b) => b.page === entry.page)) borrowed.push(entry);
}
const creditLines = borrowed.map((c) => `"${c.title}" by ${c.author}, ${c.licenceName.replace(/ \(.*/, "")}${c.licenceUrl ? ` (${c.licenceUrl})` : ""}. ${c.page}`);
if (borrowed.length) writeFileSync(beside("-credits.txt"), ["Credits for the pictures, clips and music in this reel. Paste them in the post's description.", "", ...creditLines, ...(borrowed.some((c) => c.shareAlike) ? ["", "Some of these are share-alike (CC BY-SA): a reel that uses them is shared under the same licence."] : [])].join("\n") + "\n");
if (cover) writeFileSync(beside("-cover.jpg"), cover);
writeFileSync(beside(".srt"), toSrt(buildCaptions(timeline, "minimal")));
if (spec.post) writeFileSync(beside("-post.txt"), [spec.post.title, "", spec.post.caption, "", (spec.post.hashtags || []).map((h) => (h.startsWith("#") ? h : `#${h}`)).join(" "), ...(creditLines.length ? ["", "Credits:", ...creditLines] : [])].filter((x) => x !== undefined).join("\n") + "\n");
writeFileSync(join(work, "reel.json"), JSON.stringify({ out, size: spec.size || "hd", shape: size.shape, frame: size.name, W: size.W, H: size.H, fps, range, language, total: timeline.total, voice: narration.voice || null, voices: narration.voices || [], draft: !!spec.draft, only: args.scene ? String(args.scene) : null, brand: { from: brandFrom, logo: !!logoFile, handle: brand.handle, watermark: brand.watermark?.position || null, proof: markProof, endCard: timeline.scenes.some((x) => x.endCard) }, cover: { designed: !!page.cover, file: cover ? beside("-cover.jpg") : null }, beat: spec.music?.beat ? (beat ? { bpm: beat.bpm, first: beat.first, every: beat.every, until: beat.until, onBeat: timeline.onBeat } : { found: false }) : null, clipSounds, stressed: timeline.scenes.reduce((k, x) => k + x.words.filter((w) => w.stress).length + x.textStress.length, 0), captionStyle: captionSet.style, captionFit, graphics: { proof: graphicsProof, callouts: timeline.scenes.reduce((k, x) => k + x.callouts.length, 0), icons: timeline.scenes.reduce((k, x) => k + x.icons.length, 0), opener: timeline.scenes.find((x) => x.opener)?.dur || 0 }, safe: safeProof ? { ...safeProof, zones: SAFE_ZONES } : null, sounds: placed.map((x) => ({ name: x.name, at: x.at, auto: x.auto })), cleaned, look: { name: look.name, type: look.type, typeOk, effects: look.effects, proof: lookProof, cameraMoves: timeline.scenes.filter((x) => x.camera).length, longestTransition: Math.max(0, ...timeline.scenes.map((x) => x.transitionMs)) }, captions: captions.length, asks, credits: { files: borrowed.length, needed: borrowed.filter((c) => c.creditNeeded).length, written: borrowed.length ? beside("-credits.txt") : null }, scenes: timeline.scenes.map((s) => ({ id: s.id, start: s.start, dur: s.dur, transitionMs: s.transitionMs, beatPad: s.beatPad, speed: s.speed, speaker: s.speaker, endCard: s.endCard, opener: s.opener, say: s.say, own: s.own, speech: s.speech, heard: s.speech ? s.words.map((w) => w.text).join(" ") : undefined, tidied: media[s.id]?.tidied || null, focus: media[s.id]?.focus || null, hold: s.hold, spoken: !!s.audio, words: s.words.length, media: s.media?.kind || null, transition: s.transition, motion: s.motion })) }));
step("check", "node", [join(here, "check.mjs"), "--work", work]);
console.log(`\n${spec.draft ? "Draft (small and quick, to look at; not for posting)" : args.scene ? "One scene" : "Reel"}: ${out}\nAlso: ${basename(beside("-cover.jpg"))}, ${basename(beside(".srt"))}${spec.post ? `, ${basename(beside("-post.txt"))}` : ""}${borrowed.length ? `, ${basename(beside("-credits.txt"))}` : ""}\nWork folder (delete with --clean once approved): ${work}`);
