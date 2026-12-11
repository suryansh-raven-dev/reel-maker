// Runs the listening and looking helpers (hear.py, faces.py) and the cut that tidying
// makes, keeping each result in the work folder so a second run does not repeat them.
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, statSync } from "node:fs";
import { createHash } from "node:crypto";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(dirname(fileURLToPath(import.meta.url)));
const has = (cmd, flag = "--version") => spawnSync(cmd, [flag], { stdio: "ignore" }).status === 0;
const py = () => (has("python3") ? "python3" : "python");
// Through uv when it is there (it fetches the package by itself), else this computer's Python.
const run = (script, pkg, argv, stdio) => (has("uv") ? spawnSync("uv", ["run", "--quiet", "--with", pkg, join(here, script), ...argv], { stdio }) : spawnSync(py(), [join(here, script), ...argv], { stdio }));
const tag = (file, extra) => { const st = statSync(file); return createHash("sha1").update(`${file}|${st.size}|${Math.round(st.mtimeMs)}|${extra}`).digest("hex").slice(0, 12); };

export const HEAR_PACKAGE = "faster-whisper==1.2.1", FACES_PACKAGE = "opencv-python-headless==4.14.0.94";
export const canHear = () => has("uv") || spawnSync(py(), ["-c", "import faster_whisper"], { stdio: "ignore" }).status === 0;
export const canSeeFaces = () => has("uv") || spawnSync(py(), ["-c", "import cv2"], { stdio: "ignore" }).status === 0;

// Every word in the recording with its times. `quiet` hides the running transcript.
export function hear(file, work, { model = "small", language = null, quiet = false } = {}) {
  const out = join(work, `heard-${tag(file, `${model}|${language || ""}`)}.json`);
  if (!existsSync(out)) {
    const r = run("hear.py", HEAR_PACKAGE, [file, out, "--model", model, ...(language ? ["--language", language] : [])], ["ignore", quiet ? "ignore" : "inherit", "inherit"]);
    if (r.status !== 0 || !existsSync(out)) return null;
  }
  return JSON.parse(readFileSync(out, "utf8"));
}

// Where the face is across [start, end] of the video.
export function findFaces(file, work, start, end) {
  const out = join(work, `faces-${tag(file, `${start}|${end}`)}.json`);
  if (!existsSync(out)) {
    const r = run("faces.py", FACES_PACKAGE, [file, out, String(start), String(end)], ["ignore", "ignore", "pipe"]);
    // A finder that broke is not the same as no face: say what broke.
    if (r.status !== 0 || !existsSync(out)) return { failed: String(r.stderr || "").trim().split("\n").slice(-2).join(" ") || `exit ${r.status}` };
  }
  return JSON.parse(readFileSync(out, "utf8"));
}

// A new clip holding only the kept stretches, joined, with a few milliseconds of fade at
// each join so the sound does not click. Picture and sound are cut by the same filter, so
// they cannot drift apart.
export function cutClip(file, ranges, out) {
  const parts = [], labels = [];
  ranges.forEach((r, i) => {
    const d = r.end - r.start;
    parts.push(`[0:v]trim=${r.start.toFixed(3)}:${r.end.toFixed(3)},setpts=PTS-STARTPTS[v${i}]`);
    parts.push(`[0:a]atrim=${r.start.toFixed(3)}:${r.end.toFixed(3)},asetpts=PTS-STARTPTS,afade=t=in:d=0.012,afade=t=out:st=${Math.max(0, d - 0.02).toFixed(3)}:d=0.02[a${i}]`);
    labels.push(`[v${i}][a${i}]`);
  });
  parts.push(`${labels.join("")}concat=n=${ranges.length}:v=1:a=1[v][a]`);
  const r = spawnSync("ffmpeg", ["-y", "-loglevel", "error", "-i", file, "-filter_complex", parts.join(";"), "-map", "[v]", "-map", "[a]", "-c:v", "libx264", "-preset", "veryfast", "-crf", "14", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "192k", "-ar", "48000", out], { stdio: ["ignore", "inherit", "inherit"] });
  return r.status === 0 && existsSync(out);
}
