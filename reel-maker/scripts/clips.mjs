#!/usr/bin/env node
// Turns one long recording (a talk, a webinar, a podcast with video, an interview) into
// several short clips, each its own reel with captions from what was said.
//
//   node clips.mjs <recording> [--language hi] [--model small] [--work <dir>]
//       Listens to the whole recording and writes <name>-transcript.md beside it: every
//       sentence numbered, with its time, and the stretches that read best as clips on
//       their own. Read it, pick the moments, write a picks file.
//   node clips.mjs <recording> --make <picks.json> [--draft] [--out <folder>] [any make.mjs option]
//       Makes one reel per pick, each cut on sentence edges so none opens or ends mid-word.
//
// The picks file:
//   { "reel": { "captions": { "style": "pop" }, "shape": "9:16", "tidy": true, "focus": "face" },
//     "picks": [ { "name": "why-walk", "from": 12, "to": 15, "text": "Why walk in the morning" } ] }
// "from" and "to" are sentence numbers from the transcript (or "start" and "end" in
// seconds). "reel" holds fields every clip shares (captions, shape, brand, endCard, music,
// post); "tidy" and "focus" apply to each clip's scene. A pick may add "text" (words on
// screen), "post" and any scene field of its own in "scene".
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { join, resolve, dirname, basename, extname, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { tmpdir } from "node:os";
import { parseArgs } from "./lib/cdp.mjs";
import { sentencesOf, snapPick, keepRanges, keptSeconds, hearLanguage } from "./lib/speech.mjs";
import { hear, canHear, HEAR_PACKAGE } from "./lib/hear.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const args = parseArgs(process.argv.slice(2));
const die = (message, code = 1) => { console.error(message); process.exit(code); };
const source = args._[0] ? resolve(args._[0]) : null;
if (!source) die("usage: clips.mjs <recording> [--language hi]   |   clips.mjs <recording> --make <picks.json>", 2);
if (!existsSync(source)) die(`No recording at ${source}`, 2);
const name = basename(source, extname(source)).replace(/[^\p{L}\p{N}_-]+/gu, "-").toLowerCase() || "recording";
const work = resolve(args.work || join(tmpdir(), `reel-clips-${name}`));
mkdirSync(work, { recursive: true });
if (!canHear()) die(`Listening needs the free faster-whisper package. Install uv (macOS: brew install uv; Windows: winget install astral-sh.uv; Linux: docs.astral.sh/uv), or: pip install ${HEAR_PACKAGE}`);

const isVideo = /^video$/.test(spawnSync("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=codec_type", "-of", "csv=p=0", source], { encoding: "utf8" }).stdout.trim());
console.log(`== listening to ${basename(source)} (a long recording takes about a tenth of its length)`);
const heard = hear(source, work, { model: args.model || "small", language: args.language || null, quiet: true });
if (!heard?.words?.length) die(`No speech was heard in ${basename(source)}.`);
const sentences = sentencesOf(heard);
const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

// Stretches that stand on their own as a clip: 15 to 60 seconds of whole sentences,
// opening on a sentence that hooks (a question, a number, a strong claim) and with little
// dead air. A starting list for the reader, not a verdict: the reader picks.
function candidates() {
  const hook = (t) => (/\?$/.test(t) ? 2 : 0) + (/\d/.test(t) ? 1 : 0) + (/\b(most|never|always|secret|mistake|why|how|stop|truth|nobody|everyone|biggest|best|worst)\b/i.test(t) ? 1 : 0) + (t.split(/\s+/).length <= 12 ? 1 : 0);
  const out = [];
  for (let i = 0; i < sentences.length; i++) {
    for (let j = i; j < sentences.length; j++) {
      const len = sentences[j].end - sentences[i].start;
      if (len > 60) break;
      if (len < 15) continue;
      const words = sentences.slice(i, j + 1).reduce((n, s) => n + s.text.split(/\s+/).length, 0);
      const pace = words / len; // words a second: 2 to 3.5 is lively speech
      const ends = /[.!?]["')]?$/.test(sentences[j].text) ? 1 : 0;
      const score = hook(sentences[i].text) * 2 + Math.min(pace, 3.5) + ends - Math.abs(len - 35) / 25;
      out.push({ from: sentences[i].n, to: sentences[j].n, start: sentences[i].start, end: sentences[j].end, score });
    }
  }
  // The best few that do not overlap.
  const chosen = [];
  for (const c of out.sort((a, b) => b.score - a.score)) {
    if (chosen.length >= 8) break;
    if (chosen.some((x) => c.start < x.end && x.start < c.end)) continue;
    chosen.push(c);
  }
  return chosen.sort((a, b) => a.start - b.start);
}

if (!args.make) {
  const picks = candidates();
  const file = resolve(args.out || join(dirname(source), `${name}-transcript.md`));
  const lines = [
    `# ${basename(source)}`,
    "",
    `${clock(heard.seconds)} long, ${heard.words.length} words heard (${heard.language}), ${sentences.length} sentences. ${isVideo ? "It has a picture, so each clip shows the speaker." : "It is sound only: each clip needs pictures (add \"media\" to a pick's \"scene\") or plays over a coloured background."}`,
    "",
    "## Stretches that may stand alone as clips",
    "",
    "A starting list (15 to 60 seconds, opening on a hook, whole sentences). Read the transcript and choose.",
    "",
    ...picks.map((c) => `- sentences ${c.from} to ${c.to} (${clock(c.start)} to ${clock(c.end)}, ${Math.round(c.end - c.start)}s): "${sentences[c.from - 1].text.slice(0, 90)}"`),
    "",
    "## Transcript",
    "",
    ...sentences.map((s) => `${s.n}. [${clock(s.start)}] ${s.text}`),
    "",
  ];
  writeFileSync(file, lines.join("\n"));
  console.log(`\nTranscript: ${file}\n${sentences.length} sentences, ${picks.length} stretch${picks.length === 1 ? "" : "es"} suggested:`);
  for (const c of picks) console.log(`  ${c.from}-${c.to}  ${clock(c.start)}-${clock(c.end)}  ${sentences[c.from - 1].text.slice(0, 70)}`);
  console.log(`\nNext: write a picks file and run  node clips.mjs "${args._[0]}" --make picks.json`);
  process.exit(0);
}

// ---- Making the picks ----
const picksPath = resolve(String(args.make));
if (!existsSync(picksPath)) die(`No picks file at ${picksPath}`, 2);
let picks;
try { picks = JSON.parse(readFileSync(picksPath, "utf8")); } catch (e) { die(`${picksPath} is not valid JSON: ${e.message}`, 2); }
const problems = [];
if (!Array.isArray(picks.picks) || !picks.picks.length) problems.push('picks: list at least one, e.g. { "name": "why-walk", "from": 12, "to": 15 }');
const shared = picks.reel || {};
const names = new Set();
const made = [];
(picks.picks || []).forEach((p, i) => {
  const tag = `pick ${i + 1}${p?.name ? ` ("${p.name}")` : ""}`;
  if (!p || typeof p !== "object") return problems.push(`${tag}: write it as { "name": "why-walk", "from": 12, "to": 15 }`);
  if (!/^[a-z0-9][a-z0-9-]*$/.test(String(p.name || ""))) problems.push(`${tag}: name is small letters, digits and dashes`);
  else if (names.has(p.name)) problems.push(`${tag}: two picks are named "${p.name}"`);
  names.add(p.name);
  const bySentence = p.from !== undefined || p.to !== undefined, bySeconds = p.start !== undefined || p.end !== undefined;
  if (bySentence === bySeconds) return problems.push(`${tag}: give "from" and "to" (sentence numbers) or "start" and "end" (seconds)`);
  if (bySentence && !(Number.isInteger(p.from) && p.from >= 1 && p.from <= sentences.length && (p.to === undefined || (Number.isInteger(p.to) && p.to >= p.from && p.to <= sentences.length)))) return problems.push(`${tag}: from and to are sentence numbers from 1 to ${sentences.length}, to not before from`);
  if (bySeconds && !(typeof p.start === "number" && typeof p.end === "number" && p.end > p.start)) return problems.push(`${tag}: start and end are seconds, end after start`);
  const cut = snapPick(p, sentences);
  if (!cut) return problems.push(`${tag}: no whole sentence falls in that stretch`);
  const tidy = p.tidy ?? shared.tidy;
  const ranges = tidy ? keepRanges(heard.words.filter((w) => (w.start + w.end) / 2 >= cut.start && (w.start + w.end) / 2 <= cut.end), { start: cut.start, end: cut.end, ...(typeof tidy === "object" ? tidy : {}) }) : null;
  const seconds = ranges ? keptSeconds(ranges) : cut.end - cut.start;
  if (seconds > 180) problems.push(`${tag}: it runs ${Math.round(seconds)} seconds; a Short is 3 minutes at most`);
  if (seconds < 3) problems.push(`${tag}: it is only ${seconds.toFixed(1)} seconds of speech`);
  made.push({ pick: p, cut, seconds });
});
if (problems.length) die(`The picks file is not ready:\n${problems.map((p) => `  - ${p}`).join("\n")}`);

const outDir = resolve(args.out || join(dirname(picksPath), "clips"));
mkdirSync(outDir, { recursive: true });
const pass = Object.entries(args).filter(([k]) => !["_", "make", "out", "work", "language", "model"].includes(k)).flatMap(([k, v]) => (v === true ? [`--${k}`] : [`--${k}`, String(v)]));
const results = [];
for (const { pick, cut, seconds } of made) {
  const { tidy: _t, focus: _f, ...reelFields } = shared;
  const scene = {
    id: "talk",
    media: relative(outDir, source).split("\\").join("/"),
    mediaStart: cut.start,
    mediaEnd: cut.end,
    ...(isVideo ? { speech: args.language ? { language: args.language } : true } : {}),
    ...((pick.tidy ?? shared.tidy) && isVideo ? { tidy: pick.tidy ?? shared.tidy } : {}),
    ...((pick.focus ?? shared.focus) && isVideo ? { focus: pick.focus ?? shared.focus } : {}),
    ...(pick.text ? { text: pick.text } : {}),
    ...(pick.scene || {}),
  };
  if (!isVideo) {
    // Sound only: the stretch is cut out as the person's own recording, and each sentence's
    // start times its line of the captions.
    const voice = join(outDir, `${pick.name}-voice.m4a`);
    const r = spawnSync("ffmpeg", ["-y", "-loglevel", "error", "-ss", cut.start.toFixed(2), "-to", cut.end.toFixed(2), "-i", source, "-vn", "-c:a", "aac", "-b:a", "192k", voice], { stdio: "inherit" });
    if (r.status !== 0) die(`${pick.name}: the stretch could not be cut from ${basename(source)}.`);
    const said = sentences.filter((x) => x.n >= cut.from && x.n <= cut.to);
    for (const k of ["media", "mediaStart", "mediaEnd"]) delete scene[k];
    Object.assign(scene, { voice: basename(voice), say: said.map((x) => x.text).join("\n"), lineStarts: said.map((x) => Math.max(0, +(x.start - cut.start).toFixed(2))), ...(pick.scene || {}) });
  }
  const reel = { title: pick.title || pick.text || pick.name, ...reelFields, ...(pick.post ? { post: pick.post } : {}), scenes: [scene] };
  const reelPath = join(outDir, `${pick.name}.json`);
  writeFileSync(reelPath, JSON.stringify(reel, null, 2) + "\n");
  console.log(`\n== ${pick.name}: sentences ${cut.from} to ${cut.to} (${clock(cut.start)} to ${clock(cut.end)}), about ${Math.round(seconds)}s`);
  const r = spawnSync(process.execPath, [join(here, "make.mjs"), reelPath, "--work", join(work, pick.name), ...pass], { stdio: "inherit" });
  results.push({ name: pick.name, ok: r.status === 0 });
}
const bad = results.filter((r) => !r.ok);
console.log(`\n${results.length - bad.length} of ${results.length} clips made in ${outDir}${bad.length ? `; failed: ${bad.map((b) => b.name).join(", ")}` : ""}`);
process.exit(bad.length ? 1 : 0);
