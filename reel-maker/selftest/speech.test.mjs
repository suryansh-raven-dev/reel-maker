// The speech helpers on made-up word timings:  node --test reel-maker/selftest/speech.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { isFiller, wordsIn, keepRanges, keptSeconds, placeWords, faceCamera, sentencesOf, snapPick } from "../scripts/lib/speech.mjs";

const w = (text, start, end) => ({ text, start, end });
// "So, um, here is the thing." then a long pause, then "Try it."
const words = [w("So,", 0, 0.3), w("um,", 0.6, 0.8), w("here", 1.1, 1.3), w("is", 1.3, 1.45), w("the", 1.45, 1.6), w("thing.", 1.6, 2.0), w("Try", 4.5, 4.7), w("it.", 4.7, 5.0)];

test("fillers are whole words only", () => {
  for (const t of ["um", "Um,", "uh.", "hmm", "ERM"]) assert.ok(isFiller(t), t);
  for (const t of ["umbrella", "her", "the", "a"]) assert.ok(!isFiller(t), t);
});

test("a word belongs to a stretch by its middle", () => {
  assert.deepEqual(wordsIn({ words }, 1.0, 1.5).map((x) => x.text), ["here", "is"]);
  assert.deepEqual(wordsIn({ words }, 0, 0.1), []);
});

test("tidying cuts the filler and the long pause, and keeps every other word", () => {
  const ranges = keepRanges(words, { start: 0, end: 5.2 });
  assert.equal(ranges.length, 3);
  for (let i = 1; i < ranges.length; i++) assert.ok(ranges[i].start >= ranges[i - 1].end, "ranges never overlap");
  const kept = keptSeconds(ranges);
  assert.ok(kept < 4 && kept > 2.2, `kept ${kept}s`);
  const placed = placeWords(words, ranges);
  assert.deepEqual(placed.map((x) => x.text), ["So,", "here", "is", "the", "thing.", "Try", "it."]);
  for (let i = 1; i < placed.length; i++) assert.ok(placed[i].ms >= placed[i - 1].ms, "words stay in order");
  assert.ok(placed.at(-1).ms < kept * 1000, "the last word lands inside the tidied clip");
});

test("tidying can keep the fillers", () => {
  const placed = placeWords(words, keepRanges(words, { start: 0, end: 5.2, fillers: false }), { fillers: false });
  assert.ok(placed.some((x) => x.text === "um,"));
});

test("a longer allowed pause keeps the pause", () => {
  assert.equal(keepRanges(words, { start: 0, end: 5.2, gap: 3, fillers: false }).length, 1);
});

test("the face camera follows a face across, and stays still for one that does not move", () => {
  const moving = { frames: 4, faces: [0, 1, 2, 3].map((t) => ({ t, x: 0.2 + 0.2 * t, y: 0.3, w: 0.2 })) };
  const cam = faceCamera(moving, 0, 3);
  assert.ok(Math.abs(cam.from.x - 0.2) < 0.01 && Math.abs(cam.to.x - 0.8) < 0.01, JSON.stringify(cam));
  assert.equal(cam.from.zoom, 1);
  assert.ok(cam.steady);
  const still = faceCamera({ frames: 3, faces: [0, 1, 2].map((t) => ({ t, x: 0.5, y: 0.3, w: 0.2 })) }, 0, 2);
  assert.deepEqual(still.from, still.to);
  assert.equal(faceCamera({ frames: 16, faces: [{ t: 0, x: 0.5, y: 0.3, w: 0.2 }] }, 0, 2), null, "a face in one frame of sixteen is not enough");
  assert.equal(faceCamera(null), null);
});

test("a long recording splits into sentences, and picks snap to their edges", () => {
  const s = sentencesOf({ words });
  assert.deepEqual(s.map((x) => x.text), ["So, um, here is the thing.", "Try it."]);
  const byNumber = snapPick({ from: 2, to: 2 }, s);
  assert.equal(byNumber.from, 2);
  assert.ok(byNumber.start < 4.5 && byNumber.end > 5.0);
  const bySeconds = snapPick({ start: 1.0, end: 4.9 }, s);
  assert.deepEqual([bySeconds.from, bySeconds.to], [1, 2]);
  assert.equal(snapPick({ from: 2, to: 1 }, s), null);
});
