#!/usr/bin/env node
// Makes a reel (YouTube Shorts, Instagram Reels, feed and wide video) from a reel file:
// voice-over, pictures and clips in motion, transitions, captions, then a check.
//   node make.mjs <reel.json> --plan                 what the reel is short of; makes nothing
//   node make.mjs <reel.json> [--out <file.mp4>] [--work <dir>] [--shape 9:16|16:9|1:1|4:5|5:4] [--size hd|2k] [--fps 24|30|60] [--range sdr|hdr]
//   node make.mjs --voices                            the voices this computer can use
//   node make.mjs <reel.json> --clean                 delete the work folder
import { readFileSync, writeFileSync, mkdirSync, existsSync, rmSync, readdirSync, createReadStream } from "node:fs";
import { spawn, spawnSync } from "node:child_process";
import { join, resolve, dirname, basename, normalize, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "node:http";
import { once } from "node:events";
import { tmpdir } from "node:os";
import { launch, connect, shutdown, parseArgs } from "./lib/cdp.mjs";
import { SIZES, SHAPES, frameOf, FPS, RANGES, CAPTION_STYLES, TRANSITION_MS, LANGUAGES, SCRIPTS, VOICE_LANGUAGE, specProblems, lookOf, buildTimeline, buildCaptions, toSrt, shortfalls, kindOf, mediaPath } from "./lib/plan.mjs";
import { hlgCube } from "./lib/hdr.mjs";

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

const specPath = args._[0];
if (!specPath) die("usage: make.mjs <reel.json> [--plan] [--out <file.mp4>] [--work <dir>] [--shape 9:16|16:9|1:1|4:5|5:4] [--size hd|2k] [--fps 24|30|60] [--range sdr|hdr] | --voices | --clean", 2);
if (!existsSync(specPath)) die(`No reel file at ${specPath}`, 2);
let spec;
try { spec = JSON.parse(readFileSync(specPath, "utf8")); } catch (e) { die(`${specPath} is not valid JSON: ${e.message}`, 2); }
const base = dirname(resolve(specPath));
const name = basename(specPath).replace(/\.json$/i, "");
for (const k of ["size", "range", "shape"]) if (args[k]) spec[k] = String(args[k]).toLowerCase();
if (args.fps) spec.fps = Number(args.fps);
const work = resolve(args.work || join(tmpdir(), `reel-maker-${name}`));
if (args.clean) { rmSync(work, { recursive: true, force: true }); console.log(`Deleted ${work}`); process.exit(0); }

const problems = specProblems(spec, base);
if (problems.length) die(`The reel file is not ready:\n${problems.map((p) => `  - ${p}`).join("\n")}`);
for (const tool of ["ffmpeg", "ffprobe"]) if (!has(tool, "-version")) die(`${tool} is not installed. Install ffmpeg (macOS: brew install ffmpeg; Windows: winget install ffmpeg; Linux: apt install ffmpeg).`);

const size = frameOf(spec), fps = spec.fps || 30, range = spec.range || "sdr", language = spec.language || "en";
const out = resolve(args.out || join(base, `${name}.mp4`));
const theme = { background: ["#141a2e", "#3b1d5c"], text: "#ffffff", accent: "#ffd60a", ...(spec.theme || {}) };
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
  const info = probe(file);
  if (!info?.width) die(`Scene "${s.id}": ${s.media} could not be read as a picture or a video.`);
  media[s.id] = { kind: kindOf(file), source: file, start: Number(s.mediaStart || 0), ...info };
}

const report = (timeline) => {
  const { ask, note } = shortfalls(spec, timeline, media);
  for (const a of ask) console.log(`ASK THE USER: ${a}`);
  for (const n of note) console.log(`note: ${n}`);
  return ask.length;
};

if (args.plan) {
  const timeline = buildTimeline(spec, null);
  console.log(`Plan for "${spec.title || name}": ${timeline.scenes.length} scenes, about ${(timeline.total / 1000).toFixed(0)} seconds (estimated before the voice is made), ${size.name}, ${fps} fps, ${range.toUpperCase()}, ${language === "hi" ? "Hindi" : "English"} voice, captions: ${CAPTION_STYLES[captionSet.style].name}.`);
  for (const s of timeline.scenes) console.log(`  ${s.id}: ${(s.dur / 1000).toFixed(1)}s, ${media[s.id] ? `${media[s.id].kind} ${media[s.id].width}x${media[s.id].height}` : "words on colour"}, ${s.motion}, in by ${s.transition}`);
  const n = report(timeline);
  console.log(n ? `\n${n} thing${n === 1 ? "" : "s"} to ask the user before making the reel.` : "\nNothing is missing: the reel can be made.");
  process.exit(0);
}

mkdirSync(join(work, "media"), { recursive: true });
const step = (label, cmd, argv, opts = {}) => {
  console.log(`\n== ${label}`);
  const r = spawnSync(cmd, argv, { stdio: "inherit", ...opts });
  if (r.status !== 0) die(`\n${label} failed. Fix it and run again; no reel was delivered.`, r.status || 1);
};

// Voice. On a Mac a natural on-device voice when there is one; otherwise, and
// for Hindi, a free neural voice. "offline": true keeps everything on the Mac.
const spoken = spec.scenes.filter((s) => s.say).map((s) => ({ id: s.id, say: s.say }));
let narration = {};
if (spoken.length) {
  const voiced = join(work, "voiced.json");
  const neuralNamed = /Neural$/.test(spec.voice || "");
  const macNatural = process.platform === "darwin" && !neuralNamed && (spec.voice || spec.offline || (language === "en" && /\S/.test(spawnSync("swift", [join(here, "narrate.swift"), "--voices"], { encoding: "utf8" }).stdout.replace(/No natural voice.*/s, ""))));
  if (spec.offline && process.platform !== "darwin") die('"offline": true needs a Mac for now: on Windows and Linux the voice is the free neural one, which needs internet.');
  writeFileSync(voiced, JSON.stringify({ voice: spec.voice, rate: spec.rate, language: VOICE_LANGUAGE[language] || language, offline: !!spec.offline, pronounce: spec.pronounce, respell: spec.respell, scenes: spoken }));
  if (macNatural) step("voice (on this Mac)", "swift", [join(here, "narrate.swift"), voiced, work]);
  else { const [cmd, argv] = edge([voiced, work]); step("voice (neural)", cmd, argv); }
  const made = JSON.parse(readFileSync(join(work, "narration.json"), "utf8"));
  for (const row of made.scenes) narration[row.id] = row;
  narration.voice = made.voice; narration.voiceName = made.voiceName;
  // A voice that reports fewer word marks than there are words still gets every word a time.
  for (const s of spoken) {
    const row = narration[s.id], tokens = s.say.trim().split(/\s+/);
    if (row.words.length !== tokens.length) row.words = tokens.map((text, i) => ({ text, ms: Math.round((i / tokens.length) * Math.max(200, row.ms - 200)) }));
    else row.words = row.words.map((w, i) => ({ text: tokens[i], ms: w.ms }));
  }
}

const timeline = buildTimeline(spec, narration);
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
  if (m.kind === "image") {
    ffq(["-i", m.source, "-frames:v", "1", "-vf", scale, "-q:v", "2", join(work, "media", `${tag}.jpg`)]);
    s.media = { kind: "image", file: `${tag}.jpg` };
  } else {
    const dir = join(work, "media", tag);
    rmSync(dir, { recursive: true, force: true }); mkdirSync(dir);
    const seconds = (s.dur + TRANSITION_MS + 200) / 1000;
    ffq(["-ss", String(m.start), "-i", m.source, "-t", seconds.toFixed(3), "-an", "-vf", `fps=${fps},${scale}`, "-q:v", "3", join(dir, "%05d.jpg")]);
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
const page = { W: size.W, H: size.H, fps, total: timeline.total, theme, effects: look.effects, type: look.type, fonts: FONTS, captions: captionSet, progress: !!spec.progress, scenes: timeline.scenes, captionList: captions };
const server = createServer((req, res) => {
  const path = decodeURIComponent(req.url.split("?")[0]);
  if (path === "/") return res.writeHead(200, { "content-type": "text/html" }).end('<!doctype html><meta charset="utf-8"><body style="margin:0;background:#000"><canvas id="c"></canvas><script type="module" src="/page.js"></script>');
  if (path === "/page.js") return res.writeHead(200, { "content-type": "text/javascript" }).end(readFileSync(join(here, "lib", "page.js")));
  const font = FONTS.find((f) => path === "/fonts/" + f.file);
  if (font) return res.writeHead(200, { "content-type": "font/ttf" }).end(readFileSync(join(here, "..", "assets", "fonts", font.file)));
  if (path === "/timeline.json") return res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(page));
  const file = normalize(join(work, path));
  if (!file.startsWith(join(work, "media") + sep) || !existsSync(file)) return res.writeHead(404).end();
  res.writeHead(200, { "content-type": "image/jpeg" });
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
const captionFit = await cdp.evaluate("window.captionFit()");
// Proof that the look is in the picture, measured on a frame from the middle of the reel.
const styled = look.effects.glow > 0 || look.effects.vignette > 0 || look.effects.grain > 0 || look.effects.grade !== "none" || look.effects.particles !== "none";
const lookProof = styled ? await cdp.evaluate(`window.lookProof(${Math.floor((timeline.total / 2000) * fps)})`, { awaitPromise: true }) : null;
const typeOk = await cdp.evaluate("window.typeOk()");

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
    "-c:v", "libx264", "-preset", "medium", "-crf", "17", "-profile:v", "high", "-pix_fmt", "yuv420p",
    "-x264-params", "colorprim=bt709:transfer=bt709:colormatrix=bt709",
    "-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709", "-color_range", "tv"];
}
// Film grain is detail to an encoder, and would multiply the file's size: with grain on, the rate is capped.
if (look.effects.grain > 0) { const cap = Math.round((Math.min(size.W, size.H) > 1080 ? 16 : 9) * (fps > 30 ? 1.4 : 1)); encode.push("-maxrate", `${cap}M`, "-bufsize", `${cap * 2}M`); }
const ffmpeg = spawn("ffmpeg", [...input, ...encode, "-r", String(fps), "-movflags", "+faststart", silent], { stdio: ["pipe", "inherit", "inherit"], cwd: work });
const done = once(ffmpeg, "close");
let cover = null;
const coverAt = Math.min(frames - 1, Math.round(fps * Math.min(1.6, timeline.scenes[0].dur / 1000 * 0.75)));
for (let i = 0; i < frames; i++) {
  const url = await cdp.evaluate(`render(${i})`);
  const jpg = Buffer.from(url.slice(url.indexOf(",") + 1), "base64");
  if (i === coverAt) cover = jpg;
  if (!ffmpeg.stdin.write(jpg)) await once(ffmpeg.stdin, "drain");
  if (i % (fps * 5) === 0) console.log(`  ${Math.round((i / frames) * 100)}%`);
}
ffmpeg.stdin.end();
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
chain.push(`${last}loudnorm=I=-14:TP=-1.5:LRA=11,atrim=0:${total}[out]`);
mkdirSync(dirname(out), { recursive: true });
step("mix", "ffmpeg", ["-y", "-loglevel", "error", ...inputs, "-i", silent, "-filter_complex", chain.join(";"), "-map", `${inputs.filter((x) => x === "-i").length}:v`, "-map", "[out]", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-t", total, "-movflags", "+faststart", ...(range === "hdr" ? ["-tag:v", "hvc1"] : []), out]);

const beside = (suffix) => out.replace(/\.mp4$/i, "") + suffix;
// Borrowed pictures, clips and music carry their credit (find.mjs records it beside each file).
const borrowed = [];
for (const file of [...Object.values(media).map((m) => m.source), ...(spec.music?.file ? [mediaPath(spec.music.file, base)] : [])]) {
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
writeFileSync(join(work, "reel.json"), JSON.stringify({ out, size: spec.size || "hd", shape: size.shape, frame: size.name, W: size.W, H: size.H, fps, range, language, total: timeline.total, voice: narration.voice || null, captionStyle: captionSet.style, captionFit, look: { name: look.name, type: look.type, typeOk, effects: look.effects, proof: lookProof, cameraMoves: timeline.scenes.filter((x) => x.camera).length, longestTransition: Math.max(0, ...timeline.scenes.map((x) => x.transitionMs)) }, captions: captions.length, asks, credits: { files: borrowed.length, needed: borrowed.filter((c) => c.creditNeeded).length, written: borrowed.length ? beside("-credits.txt") : null }, scenes: timeline.scenes.map((s) => ({ id: s.id, start: s.start, dur: s.dur, say: s.say, words: s.words.length, media: s.media?.kind || null, transition: s.transition, motion: s.motion })) }));
step("check", "node", [join(here, "check.mjs"), "--work", work]);
console.log(`\nReel: ${out}\nAlso: ${basename(beside("-cover.jpg"))}, ${basename(beside(".srt"))}${spec.post ? `, ${basename(beside("-post.txt"))}` : ""}${borrowed.length ? `, ${basename(beside("-credits.txt"))}` : ""}\nWork folder (delete with --clean once approved): ${work}`);
