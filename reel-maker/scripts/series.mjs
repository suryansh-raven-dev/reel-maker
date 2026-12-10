#!/usr/bin/env node
// Makes a series: many reels from one template, so every part of a channel's series
// looks and sounds the same.
//   node series.mjs <series.json> [--plan] [--draft] [--only <name>] [any make.mjs option]
// The series file sits beside the template and its media:
//   { "template": "tip.json", "out": "out", "items": [ { "name": "tip-01", "values": { "title": "...", "line": "..." } } ] }
// In the template, {{title}} is replaced by each item's value. An item may also "set"
// whole fields of the reel file (a "post", a "cover", a scene's "media" through a value).
import { readFileSync, writeFileSync, existsSync, mkdirSync, rmSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "./lib/cdp.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const args = parseArgs(process.argv.slice(2));
const die = (message, code = 1) => { console.error(message); process.exit(code); };
const file = args._[0];
if (!file) die("usage: series.mjs <series.json> [--plan] [--draft] [--only <name>]", 2);
if (!existsSync(file)) die(`No series file at ${file}`, 2);
const read = (path) => { try { return JSON.parse(readFileSync(path, "utf8")); } catch (e) { die(`${path} is not valid JSON: ${e.message}`, 2); } };
const series = read(file), base = dirname(resolve(file));

const problems = [];
if (typeof series.template !== "string" || !existsSync(resolve(base, series.template))) problems.push(`template: no reel file at ${series.template}`);
if (!Array.isArray(series.items) || !series.items.length) problems.push("items: a series needs at least one item");
const names = new Set();
(Array.isArray(series.items) ? series.items : []).forEach((item, i) => {
  const tag = `item ${i + 1}${item?.name ? ` ("${item.name}")` : ""}`;
  if (!item || typeof item !== "object") return problems.push(`${tag}: write it as { "name": "tip-01", "values": { ... } }`);
  if (!item.name || !/^[a-z0-9][a-z0-9-]*$/.test(item.name)) problems.push(`${tag}: give it a "name" of small letters, digits and dashes; it becomes the file's name`);
  else if (names.has(item.name)) problems.push(`${tag}: the name is used twice`);
  names.add(item.name);
  if (item.values !== undefined && (!item.values || typeof item.values !== "object" || Array.isArray(item.values))) problems.push(`${tag}: values is a set of names and their words: { "title": "Water first" }`);
});
if (problems.length) die(`The series file is not ready:\n${problems.map((p) => `  - ${p}`).join("\n")}`);

const template = readFileSync(resolve(base, series.template), "utf8");
// Every {{name}} in the template takes the item's value, written safely inside the JSON.
const fill = (item) => {
  const missing = new Set();
  const text = template.replace(/\{\{\s*([a-zA-Z0-9_-]+)\s*\}\}/g, (_, key) => {
    const v = key === "name" ? item.name : item.values?.[key] ?? series.values?.[key];
    if (v === undefined) { missing.add(key); return ""; }
    return JSON.stringify(String(v)).slice(1, -1);
  });
  return { text, missing: [...missing] };
};
const todo = series.items.filter((item) => !args.only || item.name === String(args.only));
if (!todo.length) die(`--only: "${args.only}" is not an item's name (${series.items.map((i) => i.name).join(", ")})`, 2);
const short = todo.map((item) => ({ item, ...fill(item) })).filter((x) => x.missing.length);
if (short.length) die(`Some items have no value for a name the template uses:\n${short.map((x) => `  - ${x.item.name}: ${x.missing.join(", ")}`).join("\n")}`);

const outDir = resolve(base, series.out || "series");
mkdirSync(outDir, { recursive: true });
const pass = Object.entries(args).filter(([k]) => !["_", "only", "out", "work"].includes(k)).flatMap(([k, v]) => (v === true ? [`--${k}`] : [`--${k}`, String(v)]));
const results = [];
for (const item of todo) {
  // The filled reel file is written beside the template, so its pictures and brand file are found.
  const reelFile = join(base, `${item.name}.series.json`);
  let reel;
  try { reel = JSON.parse(fill(item).text); } catch (e) { die(`${series.template} with ${item.name}'s values is not valid JSON: ${e.message}`); }
  Object.assign(reel, item.set || {});
  writeFileSync(reelFile, JSON.stringify(reel, null, 2));
  console.log(`\n######## ${item.name} (${results.length + 1} of ${todo.length}) ########`);
  const out = join(outDir, `${item.name}${args.draft ? "-draft" : ""}.mp4`);
  const r = spawnSync(process.execPath, [join(here, "make.mjs"), reelFile, ...pass, ...(args.plan || args.prompts ? [] : ["--out", out]), ...(args.work ? ["--work", join(resolve(String(args.work)), item.name)] : [])], { stdio: "inherit" });
  rmSync(reelFile, { force: true });
  results.push({ name: item.name, ok: r.status === 0, out });
}
const failed = results.filter((r) => !r.ok);
console.log(`\n######## series ########`);
for (const r of results) console.log(`  ${r.ok ? "ok  " : "FAIL"}  ${r.name}${r.ok && !args.plan && !args.prompts ? `  ${r.out}` : ""}`);
console.log(args.plan ? `\nPlanned ${results.length} reel${results.length === 1 ? "" : "s"}; nothing was made.` : failed.length ? `\n${failed.length} of ${results.length} failed; the others are in ${outDir}` : `\nAll ${results.length} reels are in ${outDir}`);
process.exit(failed.length ? 1 : 0);
