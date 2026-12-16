#!/usr/bin/env node
// Finds pictures, video clips and music a reel may reuse, in free libraries
// that need no account or key: Openverse (which carries Jamendo and Freesound),
// Wikimedia Commons, NASA's image and video library (space, Earth, science), the Internet
// Archive's public-domain films (history, everyday life, industry) and, for music, its
// copy of Free Music Archive. Only licences that allow reuse in a public, edited video are
// kept, and every file taken gets its credit written down.
//   node find.mjs "<what to look for>" [--kind image|video|music|sound] [--count 8] [--licence any|free] [--work <dir>]
//       searches, saves small previews and picks.html, lists the candidates. Takes nothing yet.
//   node find.mjs --take <search folder> --pick 1,4 --out <media folder>
//       downloads the chosen ones and records their credits in <media folder>/credits.json
import { mkdirSync, writeFileSync, readFileSync, existsSync, createWriteStream, rmSync } from "node:fs";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { parseArgs } from "./lib/cdp.mjs";

const args = parseArgs(process.argv.slice(2));
const die = (m, c = 1) => { console.error(m); process.exit(c); };
const AGENT = "reel-maker/1.4 (free media search; https://github.com/suryansh-raven-dev/reel-maker)";
const KINDS = ["image", "video", "music", "sound"];
// A sound is a short effect (a bell, a flute phrase, rain); music is a composed track.
const isAudio = (kind) => kind === "music" || kind === "sound";
// Licences that allow a public, edited video. "free" keeps only those with no conditions.
const OPEN = { any: ["cc0", "pdm", "by", "by-sa"], free: ["cc0", "pdm"] };
const LICENCE_NAME = { cc0: "CC0 (no conditions)", pdm: "Public domain", by: "CC BY (credit the author)", "by-sa": "CC BY-SA (credit the author; share the reel under the same licence)" };
const TYPES = { "image/jpeg": ".jpg", "image/png": ".png", "image/webp": ".webp", "video/webm": ".webm", "video/ogg": ".ogv", "video/mp4": ".mp4", "application/ogg": ".ogv", "audio/mpeg": ".mp3", "audio/mp3": ".mp3", "audio/ogg": ".ogg", "audio/flac": ".flac", "audio/wav": ".wav", "audio/x-wav": ".wav", "audio/mp4": ".m4a" };
const CAP = { image: 40, video: 120, music: 30, sound: 30 }; // megabytes
const plain = (html) => String(html || "").replace(/<[^>]*>/g, "").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/\s+/g, " ").trim();
const slug = (s) => String(s).toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "search";
const get = async (url) => {
  const r = await fetch(url, { headers: { "user-agent": AGENT, accept: "application/json" } });
  if (!r.ok) throw new Error(`${new URL(url).host} answered ${r.status}`);
  return r.json();
};

const SOURCE = { jamendo: "Jamendo", freesound: "Freesound", wikimedia_audio: "Wikimedia Commons" };
// A licence address says which licence it is; anything non-commercial or no-derivatives is not one of ours.
const licenceOf = (url) => { const u = String(url || "").toLowerCase(); return /publicdomain\/zero/.test(u) ? "cc0" : /publicdomain\/mark|\/licenses\/publicdomain/.test(u) ? "pdm" : /\/licenses\/by-sa\//.test(u) ? "by-sa" : /\/licenses\/by\//.test(u) ? "by" : null; };

async function openverse(query, kind, licences, count) {
  const path = isAudio(kind) ? "audio" : "images";
  const ask = (more) => get(`https://api.openverse.org/v1/${path}/?q=${encodeURIComponent(query)}&license=${licences.join(",")}&page_size=${Math.min(20, count * 2)}&mature=false${more}`);
  // For music, composed tracks come first; sound effects and field recordings only when there are none.
  let d = await ask(kind === "music" ? "&category=music" : kind === "sound" ? "&category=sound_effect" : "");
  if (isAudio(kind) && !(d.results || []).length) d = await ask("");
  return (d.results || []).map((r) => ({
    library: isAudio(kind) && SOURCE[r.source] ? `${SOURCE[r.source]} (through Openverse)` : "Openverse", title: plain(r.title) || "Untitled", author: plain(r.creator) || "Unknown author", licence: r.license,
    licenceUrl: r.license_url || "", page: r.foreign_landing_url || r.detail_url, url: r.url, preview: isAudio(kind) ? null : r.thumbnail,
    width: r.width || null, height: r.height || null, seconds: r.duration ? r.duration / 1000 : null, megabytes: r.filesize ? r.filesize / 1048576 : null,
  }));
}

async function commons(query, kind, licences, count) {
  const type = kind === "video" ? "video" : isAudio(kind) ? "audio" : "bitmap";
  const d = await get(`https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(`filetype:${type} ${query}`)}&gsrnamespace=6&gsrlimit=${Math.min(30, count * 3)}&prop=imageinfo&iiprop=url|size|mime|extmetadata&iiurlwidth=500&iiextmetadatafilter=LicenseShortName|Artist|License|LicenseUrl&format=json&origin=*`);
  const pages = Object.values(d.query?.pages || {}).sort((a, b) => (a.index || 0) - (b.index || 0));
  const out = [];
  for (const p of pages) {
    const i = p.imageinfo?.[0];
    if (!i) continue;
    const code = String(i.extmetadata?.License?.value || "").toLowerCase();
    const licence = code === "cc0" ? "cc0" : /^pd/.test(code) ? "pdm" : /^cc-by-sa-/.test(code) ? "by-sa" : /^cc-by-\d/.test(code) ? "by" : null;
    if (!licence || !licences.includes(licence)) continue;
    out.push({
      library: "Wikimedia Commons", title: plain(p.title.replace(/^File:/, "").replace(/\.[a-z0-9]+$/i, "")), author: plain(i.extmetadata?.Artist?.value) || "Unknown author", licence,
      licenceUrl: i.extmetadata?.LicenseUrl?.value || "", page: i.descriptionurl, url: i.url, preview: isAudio(kind) ? null : i.thumburl || null,
      width: i.width || null, height: i.height || null, seconds: i.duration || null, megabytes: i.size ? i.size / 1048576 : null,
    });
  }
  return out;
}

// Free Music Archive has no open search of its own; the Internet Archive keeps a copy
// of it that does. One track is offered from each release that matches.
async function freeMusicArchive(query, licences, count) {
  const want = [licences.includes("cc0") && "licenseurl:*publicdomain\\/zero*", licences.includes("pdm") && "licenseurl:*publicdomain\\/mark*", licences.includes("by") && "licenseurl:*licenses\\/by\\/*", licences.includes("by-sa") && "licenseurl:*licenses\\/by-sa\\/*"].filter(Boolean).join(" OR ");
  const words = query.replace(/[^\p{L}\p{N} ]+/gu, " ").trim();
  if (!words) return [];
  const q = `collection:freemusicarchive AND mediatype:audio AND (${want}) AND (${words})`;
  const d = await get(`https://archive.org/advancedsearch.php?q=${encodeURIComponent(q)}&fl[]=identifier&fl[]=title&fl[]=creator&fl[]=licenseurl&rows=${Math.min(6, count)}&sort[]=downloads+desc&output=json`);
  const out = await Promise.all((d.response?.docs || []).map(async (doc) => {
    const licence = licenceOf(doc.licenseurl);
    if (!licence || !licences.includes(licence)) return null;
    try {
      const item = await get(`https://archive.org/metadata/${encodeURIComponent(doc.identifier)}`);
      const f = (item.files || []).find((x) => /\.mp3$/i.test(x.name || "") && Number(x.length) >= 20 && Number(x.length) <= 600);
      if (!f) return null;
      const creator = Array.isArray(doc.creator) ? doc.creator[0] : doc.creator;
      return {
        library: "Free Music Archive (Internet Archive copy)", title: plain(f.title || doc.title) || "Untitled", author: plain(f.artist || creator) || "Unknown author", licence,
        licenceUrl: String(doc.licenseurl).replace(/^http:/, "https:"), page: `https://archive.org/details/${encodeURIComponent(doc.identifier)}`,
        url: `https://archive.org/download/${encodeURIComponent(doc.identifier)}/${f.name.split("/").map(encodeURIComponent).join("/")}`, preview: null,
        width: null, height: null, seconds: Number(f.length) || null, megabytes: f.size ? Number(f.size) / 1048576 : null,
      };
    } catch { return null; }
  }));
  return out.filter(Boolean);
}

// NASA's own pictures and films are not under copyright in the United States. Some items
// in its library are someone else's work (a partner agency, a photographer, a university);
// those say so in their credits or description and are left out.
const NASA_GUIDE = "https://www.nasa.gov/nasa-brand-center/images-and-media/";
const notNasasOwn = (m) => /©|copyright|courtesy of|\besa\b|european space agency|getty|reuters|associated press|\bap photo\b|university of|used with permission/i.test(`${m.description || ""} ${m.photographer || ""} ${m.secondary_creator || ""} ${m.description_508 || ""}`);
async function nasa(query, kind, licences, count) {
  if (!licences.includes("pdm") || isAudio(kind)) return [];
  const d = await get(`https://images-api.nasa.gov/search?q=${encodeURIComponent(query)}&media_type=${kind}&page_size=${Math.min(30, count * 3)}`);
  const items = (d.collection?.items || []).filter((it) => it.data?.[0] && !notNasasOwn(it.data[0])).slice(0, count + 2);
  const https = (u) => String(u || "").replace(/^http:/, "https:");
  const out = await Promise.all(items.map(async (it) => {
    const m = it.data[0];
    try {
      const files = ((await get(`https://images-api.nasa.gov/asset/${encodeURIComponent(m.nasa_id)}`)).collection?.items || []).map((x) => https(x.href));
      // A size that fits a reel and stays small enough to take: large, else medium, else the original.
      const pick = (exts) => ["~large", "~medium", "~orig"].map((size) => files.find((f) => exts.test(f) && f.includes(`${size}.`))).find(Boolean);
      const url = kind === "video" ? pick(/\.mp4$/i) : pick(/\.(jpe?g|png)$/i);
      if (!url) return null;
      return {
        library: "NASA Image and Video Library", title: plain(m.title) || m.nasa_id, author: plain(m.secondary_creator || m.photographer) || `NASA${m.center ? ` (${m.center})` : ""}`, licence: "pdm",
        licenceUrl: NASA_GUIDE, page: `https://images.nasa.gov/details/${encodeURIComponent(m.nasa_id)}`, url,
        preview: https((it.links || []).find((l) => l.render === "image")?.href) || files.find((f) => /~thumb\.jpg$/i.test(f)) || null,
        width: null, height: null, seconds: null, megabytes: null, note: "NASA's guidelines: no NASA logo use and no suggestion that NASA endorses the reel.",
      };
    } catch { return null; }
  }));
  return out.filter(Boolean);
}

// The Internet Archive's films: public-domain educational, industrial and newsreel films
// (the Prelinger collection and others), whole films, which a reel cuts with mediaStart.
async function archiveFilms(query, licences, count) {
  const want = [licences.includes("cc0") && "licenseurl:*publicdomain\\/zero*", licences.includes("pdm") && "licenseurl:*publicdomain*", licences.includes("by") && "licenseurl:*licenses\\/by\\/*", licences.includes("by-sa") && "licenseurl:*licenses\\/by-sa\\/*"].filter(Boolean).join(" OR ");
  const words = query.replace(/[^\p{L}\p{N} ]+/gu, " ").trim();
  if (!words || !want) return [];
  const q = `mediatype:movies AND (${want}) AND NOT collection:feature_films AND (${words})`;
  const d = await get(`https://archive.org/advancedsearch.php?q=${encodeURIComponent(q)}&fl[]=identifier&fl[]=title&fl[]=creator&fl[]=licenseurl&fl[]=year&rows=${Math.min(10, count + 2)}&sort[]=downloads+desc&output=json`);
  const out = await Promise.all((d.response?.docs || []).map(async (doc) => {
    const licence = licenceOf(doc.licenseurl);
    if (!licence || !licences.includes(licence)) return null;
    try {
      const item = await get(`https://archive.org/metadata/${encodeURIComponent(doc.identifier)}`);
      const fits = (f) => /\.mp4$/i.test(f.name || "") && Number(f.size || 0) <= CAP.video * 1048576;
      const f = (item.files || []).filter(fits).sort((a, b) => (Number(b.height) || 0) - (Number(a.height) || 0) || Number(b.size || 0) - Number(a.size || 0))[0];
      if (!f) return null;
      const creator = Array.isArray(doc.creator) ? doc.creator[0] : doc.creator;
      return {
        library: "Internet Archive", title: `${plain(doc.title) || doc.identifier}${doc.year ? ` (${doc.year})` : ""}`, author: plain(creator) || "Unknown author", licence,
        licenceUrl: String(doc.licenseurl).replace(/^http:/, "https:"), page: `https://archive.org/details/${encodeURIComponent(doc.identifier)}`,
        url: `https://archive.org/download/${encodeURIComponent(doc.identifier)}/${f.name.split("/").map(encodeURIComponent).join("/")}`, preview: `https://archive.org/services/img/${encodeURIComponent(doc.identifier)}`,
        width: Number(f.width) || null, height: Number(f.height) || null, seconds: Number(f.length) || null, megabytes: f.size ? Number(f.size) / 1048576 : null,
        note: Number(f.length) > 90 ? "a whole film: cut the moment you want with mediaStart and mediaEnd" : undefined,
      };
    } catch { return null; }
  }));
  return out.filter(Boolean);
}

async function download(url, file, kind) {
  if (!/^https:\/\//.test(url)) throw new Error("not a secure web address");
  const r = await fetch(url, { headers: { "user-agent": AGENT } });
  if (!r.ok) throw new Error(`answered ${r.status}`);
  if (!/^https:\/\//.test(r.url)) throw new Error("redirected to an insecure address");
  const type = (r.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
  const ext = TYPES[type];
  const want = isAudio(kind) ? /^audio|application\/ogg/ : kind === "video" ? /^video|application\/ogg/ : /^image/;
  if (!ext || !want.test(type)) throw new Error(`it is "${type || "unknown"}", not ${isAudio(kind) ? "audio" : `a ${kind}`}`);
  const cap = CAP[kind] * 1048576;
  if (Number(r.headers.get("content-length") || 0) > cap) throw new Error(`larger than ${CAP[kind]} MB`);
  let got = 0;
  const meter = async function* (source) { for await (const chunk of source) { got += chunk.length; if (got > cap) throw new Error(`larger than ${CAP[kind]} MB`); yield chunk; } };
  const path = file + ext;
  try { await pipeline(Readable.fromWeb(r.body), meter, createWriteStream(path)); } catch (e) { rmSync(path, { force: true }); throw e; }
  return path;
}

if (args.take) {
  const from = resolve(String(args.take));
  if (!existsSync(join(from, "candidates.json"))) die(`No search results in ${from}. Search first.`, 2);
  if (!args.pick || !args.out) die("usage: find.mjs --take <search folder> --pick 1,4 --out <media folder>", 2);
  const found = JSON.parse(readFileSync(join(from, "candidates.json"), "utf8"));
  const out = resolve(String(args.out));
  mkdirSync(out, { recursive: true });
  const book = join(out, "credits.json");
  const credits = existsSync(book) ? JSON.parse(readFileSync(book, "utf8")) : {};
  for (const n of String(args.pick).split(",").map((x) => Number(x.trim()))) {
    const c = found.items[n - 1];
    if (!c) { console.error(`  ${n}: there is no candidate with that number`); continue; }
    try {
      const path = await download(c.url, join(out, `${found.slug}-${String(n).padStart(2, "0")}`), found.kind);
      const name = path.split(/[\\/]/).pop();
      credits[name] = { ...(c.note ? { note: c.note } : {}), title: c.title, author: c.author, licence: c.licence, licenceName: LICENCE_NAME[c.licence], licenceUrl: c.licenceUrl, page: c.page, library: c.library, shareAlike: c.licence === "by-sa", creditNeeded: c.licence === "by" || c.licence === "by-sa" };
      console.log(`  ${n}: saved ${path}`);
    } catch (e) { console.error(`  ${n}: could not be taken (${e.message}). Pick another.`); }
  }
  writeFileSync(book, JSON.stringify(credits, null, 2));
  console.log(`Credits recorded in ${book}. A reel that uses these files writes them to <name>-credits.txt.`);
  process.exit(0);
}

const query = args._.join(" ").trim();
const kind = args.kind || "image";
if (!query) die('usage: find.mjs "<what to look for>" [--kind image|video|music|sound] [--count 8] [--licence any|free] [--work <dir>]', 2);
if (!KINDS.includes(kind)) die(`--kind: "${kind}" is not one of: ${KINDS.join(", ")}`, 2);
const licences = OPEN[args.licence || "any"];
if (!licences) die('--licence is "any" (default: also licences that ask for credit) or "free" (no conditions at all)', 2);
const count = Math.max(1, Math.min(12, Number(args.count || 8)));

const results = await Promise.allSettled([kind === "video" ? Promise.resolve([]) : openverse(query, kind, licences, count), commons(query, kind, licences, count), nasa(query, kind, licences, count), ...(kind === "music" ? [freeMusicArchive(query, licences, count)] : []), ...(kind === "video" ? [archiveFilms(query, licences, count)] : [])]);
for (const r of results) if (r.status === "rejected") console.error(`note: one library did not answer (${r.reason.message})`);
// Take turns between the libraries, drop what is too small or too big to use.
const lists = results.map((r) => (r.status === "fulfilled" ? r.value : [])).map((list) => list.filter((c) => c.url && (isAudio(kind) || !c.width || Math.min(c.width, c.height) >= (kind === "video" ? 360 : 700)) && (isAudio(kind) || !c.width || c.width / c.height <= 2.4) && (!c.megabytes || c.megabytes <= CAP[kind]) && (kind !== "video" || !c.seconds || c.seconds >= 3) && (kind !== "music" || !c.seconds || c.seconds >= 15) && (kind !== "sound" || !c.seconds || c.seconds <= 60)));
const items = [];
for (let i = 0; items.length < count && lists.some((l) => l[i]); i++) for (const l of lists) if (l[i] && items.length < count) items.push(l[i]);
if (!items.length) die(`Nothing reusable found for "${query}" (${kind}). Try plainer or broader words, in English.`, 3);

const dir = resolve(args.work || join(tmpdir(), "reel-maker-find"), `${slug(query)}-${kind}`);
rmSync(dir, { recursive: true, force: true });
mkdirSync(dir, { recursive: true });
await Promise.all(items.map(async (c, i) => {
  c.thumb = null;
  if (!c.preview) return;
  // A preview that fails once is tried once more; a missing preview is not a reason to drop the candidate.
  for (let go = 0; go < 2 && !c.thumb; go++) try { c.thumb = (await download(c.preview, join(dir, String(i + 1).padStart(2, "0")), "image")).split(/[\\/]/).pop(); } catch { await new Promise((r) => setTimeout(r, 600)); }
}));
writeFileSync(join(dir, "candidates.json"), JSON.stringify({ query, kind, slug: slug(query), items }, null, 2));
const esc = (s) => String(s).replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[ch]));
writeFileSync(join(dir, "picks.html"), `<!doctype html><meta charset="utf-8"><title>Picks for ${esc(query)}</title><style>body{font:15px system-ui;margin:24px;background:#111;color:#eee}div{display:inline-block;width:300px;margin:0 16px 24px 0;vertical-align:top}img{width:300px;height:200px;object-fit:cover;border-radius:8px;background:#333}a{color:#9cf}audio{width:300px}b{font-size:20px}</style><h1>${esc(query)} (${kind})</h1>` + items.map((c, i) => `<div>${c.thumb ? `<img src="${esc(c.thumb)}" alt="">` : ""}${isAudio(kind) && /^https:\/\//.test(c.url) ? `<audio controls preload="none" src="${esc(c.url)}"></audio>` : ""}<p><b>${i + 1}.</b> ${esc(c.title)}<br>${esc(c.author)} · ${esc(LICENCE_NAME[c.licence])}<br>${/^https?:\/\//i.test(c.page) ? `<a href="${esc(c.page)}">source page</a>` : "no source page"}</p></div>`).join(""));
console.log(`${items.length} reusable ${kind === "music" ? "tracks" : kind + "s"} for "${query}". Nothing is taken yet.\n`);
items.forEach((c, i) => console.log(`${String(i + 1).padStart(2)}. ${c.title}\n    by ${c.author} · ${LICENCE_NAME[c.licence]} · ${c.library}${c.width ? ` · ${c.width} x ${c.height}` : ""}${c.seconds ? ` · ${Math.round(c.seconds)}s` : ""}${c.note ? `\n    note: ${c.note}` : ""}\n    ${c.page}${c.thumb ? `\n    preview: ${join(dir, c.thumb)}` : ""}`));
console.log(`\nAll previews on one page: ${join(dir, "picks.html")}\nTo take some: node find.mjs --take "${dir}" --pick 1,3 --out <media folder>`);
