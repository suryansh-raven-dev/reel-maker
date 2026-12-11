// What is done with a clip's own speech once it has been heard (hear.py): which words fall
// in the stretch a scene uses, which silences and fillers to cut, where the words land
// after the cut, where the speaker's face is, and where a long recording's sentences end.
// No files, no processes: make.mjs and clips.mjs do those.

// Sounds people make while thinking. Only whole words, so "umbrella" and "her" are safe.
const FILLERS = new Set(["um", "umm", "uh", "uhh", "uhm", "er", "erm", "hmm", "hm", "mm", "mmm", "ah", "eh"]);
const bare = (t) => String(t).toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, "");
export const isFiller = (text) => FILLERS.has(bare(text));

// The words said inside [start, end] of the recording, in seconds. A word counts when its
// middle is inside, so a cut that lands mid-word keeps or drops it whole.
export function wordsIn(heard, start, end) {
  return (heard.words || []).filter((w) => { const mid = (w.start + w.end) / 2; return mid >= start && mid <= end; });
}

// The stretches to keep when tidying: runs of words with no pause longer than `gap`
// between them, each with a breath of room at both ends. Fillers are dropped first.
// Returns [{ start, end }] in recording seconds, in order, never overlapping.
export function keepRanges(words, { start, end, gap = 0.6, fillers = true, before = 0.1, after = 0.16 } = {}) {
  const said = fillers ? words.filter((w) => !isFiller(w.text)) : words;
  if (!said.length) return [];
  const runs = [];
  for (const w of said) {
    const run = runs.at(-1);
    // A word the model stretched across a pause still ends where the next one starts.
    if (run && w.start - run.end <= gap && run.last === words[words.indexOf(w) - 1]) { run.end = Math.max(run.end, w.end); run.last = w; }
    else runs.push({ start: w.start, end: w.end, last: w });
  }
  const out = [];
  for (const r of runs) {
    const a = Math.max(start, r.start - before, out.at(-1)?.end ?? start), b = Math.min(end, r.end + after);
    if (b - a < 0.2) continue;
    // Two stretches that the breathing room made touch are one stretch.
    if (out.length && a - out.at(-1).end < 0.05) out.at(-1).end = b; else out.push({ start: a, end: b });
  }
  return out;
}

// Seconds the ranges keep, and the seconds they cut out of [start, end].
export const keptSeconds = (ranges) => ranges.reduce((n, r) => n + (r.end - r.start), 0);

// Where each word lands once only the ranges are kept: [{ text, ms }] on the new clock,
// in the shape the timeline takes. Words outside every range are gone.
export function placeWords(words, ranges, { fillers = true } = {}) {
  const out = [];
  let offset = 0;
  for (const r of ranges) {
    for (const w of words) {
      const mid = (w.start + w.end) / 2;
      if (mid < r.start || mid > r.end || (fillers && isFiller(w.text))) continue;
      out.push({ text: w.text, ms: Math.max(0, Math.round((offset + Math.max(r.start, w.start) - r.start) * 1000)) });
    }
    offset += r.end - r.start;
  }
  return out;
}

// The camera that keeps a face in the frame: a straight line fitted through where the face
// was found (so one wrong find barely moves it), read at the stretch's first and last
// moment, which the camera glides between. Null when a face was found in fewer than a
// third of the frames looked at.
export function faceCamera(found, start, end) {
  const faces = found?.faces || [];
  if (!faces.length || faces.length < Math.max(2, (found.frames || faces.length) / 3)) return null;
  const fit = (key) => {
    const n = faces.length, mt = faces.reduce((a, f) => a + f.t, 0) / n, mv = faces.reduce((a, f) => a + f[key], 0) / n;
    const sxx = faces.reduce((a, f) => a + (f.t - mt) ** 2, 0), sxy = faces.reduce((a, f) => a + (f.t - mt) * (f[key] - mv), 0);
    const slope = sxx > 0 ? sxy / sxx : 0;
    return (t) => mv + slope * (t - mt);
  };
  const x = fit("x"), y = fit("y");
  const t0 = start ?? faces[0].t, t1 = end ?? faces.at(-1).t;
  // A little room above the face: eyes sit high in a good portrait.
  const point = (t) => ({ x: +Math.min(1, Math.max(0, x(t))).toFixed(3), y: +Math.min(0.5, Math.max(0, y(t) + 0.08)).toFixed(3), zoom: 1 });
  const from = point(t0), to = point(t1);
  // A speaker who barely moves gets a still frame, not a slow drift.
  if (Math.abs(from.x - to.x) < 0.04 && Math.abs(from.y - to.y) < 0.04) return { from, to: from };
  return { from, to, steady: true };
}

// Whisper's language code for a reel's language, or null to let it work the language out.
export const hearLanguage = (lang) => ({ en: "en", hi: "hi", ta: "ta", te: "te", bn: "bn", mr: "mr", sa: "sa" })[lang] || null;

// ---- A long recording, for clips.mjs ----

// The recording as numbered sentences a reader can pick moments from. Whisper's own
// segments run long, so they are split again at sentence ends using the word times.
export function sentencesOf(heard) {
  const out = [];
  let cur = [];
  const flush = () => { if (cur.length) out.push({ n: out.length + 1, start: cur[0].start, end: cur.at(-1).end, text: cur.map((w) => w.text).join(" ") }); cur = []; };
  const ws = heard.words || [];
  ws.forEach((w, i) => {
    cur.push(w);
    const pause = i + 1 < ws.length ? ws[i + 1].start - w.end : 9;
    if (/[.!?।॥]["')\]]?$/.test(w.text) || pause > 0.9 || cur.length >= 40) flush();
  });
  flush();
  return out;
}

// A pick's start and end moved to the nearest sentence edges, so a clip never opens or
// closes mid-sentence. `from` and `to` are sentence numbers, or seconds.
export function snapPick(pick, sentences) {
  const byN = (n) => sentences.find((s) => s.n === n);
  let a, b;
  if (pick.from !== undefined || pick.to !== undefined) { a = byN(pick.from); b = byN(pick.to ?? pick.from); }
  else {
    a = sentences.reduce((best, s) => (Math.abs(s.start - pick.start) < Math.abs(best.start - pick.start) ? s : best), sentences[0]);
    b = sentences.reduce((best, s) => (Math.abs(s.end - pick.end) < Math.abs(best.end - pick.end) ? s : best), sentences[0]);
  }
  if (!a || !b || b.end <= a.start) return null;
  return { start: Math.max(0, +(a.start - 0.15).toFixed(2)), end: +(b.end + 0.25).toFixed(2), from: a.n, to: b.n, text: sentences.filter((s) => s.n >= a.n && s.n <= b.n).map((s) => s.text).join(" ") };
}
