#!/usr/bin/env node
// Makes the self-test's clip of someone talking, with long pauses and "um"s for tidying to
// cut:  node talk.mjs   (writes ./media/speaking.mp4 and ./media/noisy-voice.wav; needs uv and internet for the voice)
// A drawn test picture stands in for the speaker; the sound is a free neural voice.
import { spawnSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { tmpdir } from "node:os";

const dir = join(dirname(fileURLToPath(import.meta.url)), "media");
const tmp = join(tmpdir(), `reel-talk-${process.pid}`);
mkdirSync(dir, { recursive: true });
mkdirSync(tmp, { recursive: true });
const run = (cmd, argv) => { const r = spawnSync(cmd, argv, { stdio: "inherit" }); if (r.status !== 0) { rmSync(tmp, { recursive: true, force: true }); process.exit(1); } };
// Each line, then the quiet after it.
const lines = [
  ["So, um, here is the thing about morning walks.", 1.8],
  ["They wake you up, uh, better than coffee does.", 1.4],
  ["And, um, you only need ten minutes.", 2.0],
  ["Try it tomorrow.", 0.6],
];
const list = [];
lines.forEach(([text, quiet], i) => {
  const mp3 = join(tmp, `${i}.mp3`), wav = join(tmp, `${i}.wav`);
  run("uv", ["run", "--quiet", "--with", "edge-tts==7.4.2", "edge-tts", "--voice", "en-US-AriaNeural", "--text", text, "--write-media", mp3]);
  run("ffmpeg", ["-y", "-loglevel", "error", "-i", mp3, "-af", `apad=pad_dur=${quiet}`, "-ar", "48000", "-ac", "1", wav]);
  list.push(`file '${wav.replace(/\\/g, "/")}'`);
});
writeFileSync(join(tmp, "list.txt"), list.join("\n"));
run("ffmpeg", ["-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", join(tmp, "list.txt"), join(tmp, "talk.wav")]);
run("ffmpeg", ["-y", "-loglevel", "error", "-f", "lavfi", "-i", "testsrc2=s=1280x720:rate=30", "-i", join(tmp, "talk.wav"), "-shortest", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "26", "-c:a", "aac", join(dir, "speaking.mp4")]);
// The first two lines again with a fan's hiss and a mains hum under them, for the noise clean-up.
writeFileSync(join(tmp, "two.txt"), list.slice(0, 2).join("\n"));
run("ffmpeg", ["-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", join(tmp, "two.txt"), "-f", "lavfi", "-i", "anoisesrc=c=pink:a=0.035:d=30", "-f", "lavfi", "-i", "sine=f=60:d=30", "-filter_complex", "[2:a]volume=0.03[h];[0:a][1:a][h]amix=inputs=3:normalize=0:duration=first", "-ar", "48000", join(dir, "noisy-voice.wav")]);
rmSync(tmp, { recursive: true, force: true });
console.log(`talking clip ready: ${join(dir, "speaking.mp4")}; noisy recording: ${join(dir, "noisy-voice.wav")}`);
