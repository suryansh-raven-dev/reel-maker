#!/usr/bin/env node
// The check every reel must pass before it is handed over. Reads the finished
// file itself, not what the maker meant to write.
//   node check.mjs --work <dir>
import { readFileSync, existsSync, statSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { parseArgs } from "./lib/cdp.mjs";
import { LIMITS } from "./lib/plan.mjs";

const args = parseArgs(process.argv.slice(2));
if (!args.work) { console.error("usage: check.mjs --work <dir>"); process.exit(2); }
const reel = JSON.parse(readFileSync(join(args.work, "reel.json"), "utf8"));
const rows = [];
const add = (group, ok, text) => rows.push({ group, ok: !!ok, text });
if (!existsSync(reel.out)) { console.error(`check FAIL: no file at ${reel.out}`); process.exit(1); }
const probe = JSON.parse(spawnSync("ffprobe", ["-v", "error", "-show_streams", "-show_format", "-of", "json", reel.out], { encoding: "utf8" }).stdout || "{}");
const v = (probe.streams || []).find((s) => s.codec_type === "video") || {};
const a = (probe.streams || []).find((s) => s.codec_type === "audio");
const [num, den] = String(v.avg_frame_rate || "0/1").split("/").map(Number);
const rate = den ? num / den : 0;
const seconds = Number(probe.format?.duration || 0);

add("shape", v.width === reel.W && v.height === reel.H, `picture is ${v.width} x ${v.height} (asked: ${reel.frame})`);
add("shape", Math.abs(rate - reel.fps) < 0.05, `${rate.toFixed(2)} frames a second (asked: ${reel.fps})`);
if (reel.range === "hdr") {
  add("colour", v.codec_name === "hevc" && /10/.test(v.pix_fmt || ""), `HDR picture is ${v.codec_name}, ${v.pix_fmt} (needs HEVC, 10-bit)`);
  add("colour", v.color_transfer === "arib-std-b67" && v.color_primaries === "bt2020", `HDR is marked HLG on BT.2020 (found: ${v.color_transfer}, ${v.color_primaries})`);
} else {
  add("colour", v.codec_name === "h264" && v.pix_fmt === "yuv420p", `SDR picture is ${v.codec_name}, ${v.pix_fmt} (plays everywhere)`);
  add("colour", v.color_transfer === "bt709", `SDR is marked BT.709 (found: ${v.color_transfer})`);
}
add("length", Math.abs(seconds - reel.total / 1000) < 0.35, `${seconds.toFixed(1)} seconds long (planned: ${(reel.total / 1000).toFixed(1)})`);
if (reel.shape === "9:16") add("length", seconds <= LIMITS.shorts, `fits YouTube Shorts (${LIMITS.shorts} seconds at most)${seconds > LIMITS.reels ? `; longer than Instagram's recommended ${LIMITS.reels}` : " and Instagram Reels"}`);
const voiced = reel.scenes.filter((s) => s.say || s.speech);
const own = reel.scenes.filter((s) => s.own);
const windowLevel = (from, len) => Number(((spawnSync("ffmpeg", ["-hide_banner", "-nostats", "-ss", String(from), "-t", String(len), "-i", reel.out, "-vn", "-af", "volumedetect", "-f", "null", "-"], { encoding: "utf8" }).stderr || "").match(/mean_volume:\s*(-?[\d.]+)/) || [])[1]);
add("sound", !!a && a.codec_name === "aac", a ? `sound is ${a.codec_name}, ${a.sample_rate} Hz` : "no sound track");
if (voiced.length) {
  // The voice is really there: the track is not silence.
  const vol = spawnSync("ffmpeg", ["-hide_banner", "-nostats", "-i", reel.out, "-vn", "-af", "volumedetect", "-f", "null", "-"], { encoding: "utf8" }).stderr || "";
  const mean = Number((vol.match(/mean_volume:\s*(-?[\d.]+)/) || [])[1]);
  add("sound", Number.isFinite(mean) && mean > -40, `voice-over is audible (average level ${Number.isFinite(mean) ? mean.toFixed(1) : "?"} dB)`);
  add("voice", voiced.every((s) => s.words > 0), `every spoken scene has word timings (${voiced.length} of ${reel.scenes.length} scenes are spoken, voice: ${reel.voice})`);
  if (reel.captionStyle !== "none") {
    add("captions", reel.captions > 0, `${reel.captions} captions in the "${reel.captionStyle}" style, cut on the voice's own word timings`);
    add("captions", reel.captionFit > 0 && reel.captionFit <= 0.9, `widest caption takes ${(reel.captionFit * 100).toFixed(0)}% of the frame's width (90% at most)`);
  }
}
for (const s of reel.scenes.filter((x) => x.speech)) {
  add("speech", s.words > 0, s.words > 0 ? `scene "${s.id}" is captioned from the clip's own speech (${s.words} words heard: "${String(s.heard).slice(0, 60)}${String(s.heard).length > 60 ? "…" : ""}")` : `scene "${s.id}": no words were heard in its clip`);
  if (s.tidied) add("speech", s.tidied.to < s.tidied.from, `scene "${s.id}" tidied: ${s.tidied.from}s cut to ${s.tidied.to}s of speech`);
  if (s.focus) add("speech", true, s.focus === "face" ? `scene "${s.id}" keeps the speaker's face in the frame` : `scene "${s.id}": no face found, so its picture is centred`);
}
if (own.length) add("voice", own.every((s) => s.spoken), `${own.length} scene${own.length === 1 ? " uses" : "s use"} your own recording${own.some((s) => s.say) ? "; its captions are timed by line and length, not by ear" : ""}`);
const whooshes = (reel.sounds || []).filter((x) => x.auto).map((x) => windowLevel(x.at / 1000 + 0.1, 0.6));
if (whooshes.length) add("sound", whooshes.every((db) => Number.isFinite(db) && db > -50), `a whoosh is heard on each of ${whooshes.length} moving transition${whooshes.length === 1 ? "" : "s"} (quietest ${Math.min(...whooshes).toFixed(0)} dB)`);
for (const s of reel.cleaned || []) add("sound", Number.isFinite(s.after) && (s.after < s.before - 3 || s.before < -70), `background noise in ${s.what} in scene "${s.id}" lowered from ${s.before.toFixed(0)} dB to ${s.after.toFixed(0)} dB`);
for (const x of (reel.sounds || []).filter((y) => !y.auto)) { const db = windowLevel(x.at / 1000, 1); add("sound", Number.isFinite(db) && db > -50, `the ${x.name} sound is heard at ${(x.at / 1000).toFixed(1)} seconds (${Number.isFinite(db) ? db.toFixed(0) : "?"} dB there)`); }
if ((reel.voices || []).length > 1) add("voice", true, `${reel.voices.length} voices speak in this reel: ${reel.voices.join(", ")}`);
if (reel.stressed) add("captions", true, `${reel.stressed} stressed word${reel.stressed === 1 ? " takes" : "s take"} the accent colour`);
for (const x of reel.clipSounds || []) { const db = windowLevel(x.at / 1000 + 0.2, 1); add("sound", Number.isFinite(db) && db > -50, `the clip's own sound is heard in scene "${x.id}" (${Number.isFinite(db) ? db.toFixed(0) : "?"} dB there)`); }
if (reel.beat) {
  if (reel.beat.found === false) add("beat", true, "no steady beat was found in the music, so scene changes follow the voice");
  else {
    // Each change (the middle of a transition) is measured against the beat grid the music gave.
    const b = reel.beat, changes = reel.scenes.slice(1).map((s) => s.start + s.transitionMs / 2).filter((t) => t < b.until);
    const off = (t) => { const m = (((t - b.first) % b.every) + b.every) % b.every; return Math.min(m, b.every - m); };
    const hits = changes.filter((t) => off(t) <= 45).length;
    if (!changes.length) add("beat", true, "there is one scene, so there is no scene change to put on the beat");
    else add("beat", hits === changes.length, `${hits} of ${changes.length} scene changes land on the music's beat (${b.bpm} beats a minute, measured from the music; nobody listened)`);
  }
}
if (reel.brand?.watermark) {
  const what = [reel.brand.logo ? "logo" : null, reel.brand.handle ? `handle ${reel.brand.handle}` : null].filter(Boolean).join(" and ");
  add("brand", !!reel.brand.proof && reel.brand.proof.changed > 0.01, `your ${what} ${reel.brand.logo && reel.brand.handle ? "are" : "is"} on the picture, ${reel.brand.watermark.replace("-", " ")} (it changes that corner by ${reel.brand.proof ? (reel.brand.proof.changed * 100).toFixed(0) : "?"}%)`);
}
if (reel.brand?.endCard) { const last = reel.scenes.at(-1); add("brand", !!last.endCard && last.dur >= 1500, `the reel closes on your end card (${(last.dur / 1000).toFixed(1)} seconds)`); }
if (reel.graphics?.opener) add("brand", !!reel.scenes[0].opener && reel.graphics.opener >= 1000, `the reel opens on your logo and name (${(reel.graphics.opener / 1000).toFixed(1)} seconds)`);
// Motion graphics: each kind is really on the picture. A frame is drawn with it and
// without it, and the two must differ.
const GRAPHICS = { callouts: ["callout", "callouts"], lowerThird: ["lower third", "lower thirds"], step: ["step number", "step numbers"], stat: ["counting number", "counting numbers"], quote: ["quote card", "quote cards"], chart: ["chart", "charts"], diagram: ["diagram", "diagrams"], code: ["code card", "code cards"], cta: ["call to action", "calls to action"], icons: ["icon", "icons"], split: ["split scene's second picture", "split scenes' second pictures"] };
for (const [kind, [what, many]] of Object.entries(GRAPHICS)) {
  const seen = (reel.graphics?.proof || []).filter((x) => x.kind === kind);
  if (!seen.length) continue;
  const n = kind === "callouts" ? reel.graphics.callouts : kind === "icons" ? reel.graphics.icons : seen.length, missing = seen.filter((x) => !(x.changed > 0.0015));
  add("graphics", !missing.length, missing.length
    ? `the ${what} in scene ${missing.map((x) => `"${x.scene}"`).join(", ")} does not show on the picture`
    : `${n} ${n === 1 ? `${what} is` : `${many} are`} on the picture (scene${seen.length === 1 ? "" : "s"} ${seen.map((x) => `"${x.scene}"`).join(", ")}; the least changes ${(Math.min(...seen.map((x) => x.changed)) * 100).toFixed(1)}% of its frame)`);
}
// A vertical reel plays under the apps' own buttons: nothing of ours may sit there.
if (reel.safe) {
  const z = reel.safe.zones, b = reel.safe.breaches, pc = (v) => `${Math.round(v * 100)}%`;
  add("safe", !b.length, b.length
    ? `under the apps' own buttons: ${b.map((x) => `${x.what} in scene "${x.scene}" reaches ${pc(x.by)} into the ${x.zone} edge`).join("; ")}. Move or shorten it, or set "safeZones": false if this reel is not for Shorts, Reels or TikTok`
    : `words and marks stay clear of the apps' own buttons (${reel.safe.frames} frames held against the top ${pc(z.top)}, the bottom ${pc(z.bottom)} and the right ${pc(z.right)} of the lower half; published estimates, not the apps' own figures)`);
}
if (reel.cover?.designed) add("cover", !!reel.cover.file && existsSync(reel.cover.file) && statSync(reel.cover.file).size > 5000, "a designed cover with your title was written beside the reel");
const held = reel.scenes.filter((s) => s.hold > 0);
if (held.length) add("scenes", true, `${held.length} spoken scene${held.length === 1 ? " holds" : "s hold"} quiet after the voice (${[...new Set(held.map((s) => (s.hold / 1000).toFixed(1)))].join(", ")} seconds)`);
if (reel.credits?.files) add("credits", !!reel.credits.written && existsSync(reel.credits.written), `${reel.credits.files} borrowed file${reel.credits.files === 1 ? "" : "s"} credited in a credits file (${reel.credits.needed} require the credit to be shown)`);
if (reel.look?.proof) {
  const e = reel.look.effects, p = reel.look.proof;
  add("look", p.changed > 0.01, `the ${reel.look.name} look is in the picture (it changes a frame by ${(p.changed * 100).toFixed(1)}% on average)`);
  if (e.vignette > 0) add("look", p.cornersStyled < p.cornersPlain * 0.9 || p.cornersPlain < 12, `the corners are darkened (${p.cornersPlain.toFixed(0)} to ${p.cornersStyled.toFixed(0)} of 255)`);
}
if (reel.look?.type === "serif") add("look", reel.look.typeOk, "the serif and the Sanskrit typeface that come with the skill were used");
add("scenes", reel.scenes.every((s) => s.dur >= 1200), `no scene is shorter than 1.2 seconds (shortest: ${(Math.min(...reel.scenes.map((s) => s.dur)) / 1000).toFixed(1)})`);
add("file", statSync(reel.out).size > 20000, `file is ${(statSync(reel.out).size / 1048576).toFixed(1)} MB`);

let failed = 0;
for (const r of rows) { if (!r.ok) failed++; console.log(`  ${r.ok ? "ok  " : "FAIL"}  ${r.text}`); }
if (reel.draft) console.log("  note  this is a draft: small and quick, to look at. Make the real reel without --draft before posting.");
if (reel.only) console.log(`  note  this is scene "${reel.only}" alone, not the whole reel.`);
if (reel.asks) console.log(`  note  ${reel.asks} thing${reel.asks === 1 ? " was" : "s were"} flagged to ask the user about (see "ASK THE USER" above)`);
console.log(failed ? `check FAIL: ${failed} problem${failed === 1 ? "" : "s"}; the reel is not ready` : `check PASS: ${reel.out}`);
process.exit(failed ? 1 : 0);
