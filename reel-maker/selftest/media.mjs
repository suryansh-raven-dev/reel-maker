#!/usr/bin/env node
// Draws the self-test's pictures and clip with ffmpeg, so the test needs no
// photos of its own:  node media.mjs   (writes ./media beside this file)
import { spawnSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
const dir = join(dirname(fileURLToPath(import.meta.url)), "media");
mkdirSync(dir, { recursive: true });
const ff = (argv) => { const r = spawnSync("ffmpeg", ["-y", "-loglevel", "error", ...argv], { stdio: "inherit" }); if (r.status !== 0) process.exit(1); };
// Three stills: a tall one, a wide one, a small one (to trip the "too small" note).
ff(["-f", "lavfi", "-i", "gradients=s=1440x2400:c0=0x0b3d91:c1=0xff7a59:x0=0:y0=0:x1=1440:y1=2400:d=1", "-frames:v", "1", join(dir, "tall.jpg")]);
ff(["-f", "lavfi", "-i", "mandelbrot=s=1920x1080:start_scale=0.9:end_scale=0.9", "-frames:v", "1", join(dir, "wide.jpg")]);
ff(["-f", "lavfi", "-i", "gradients=s=400x500:c0=0x1b998b:c1=0xf4d35e:d=1", "-frames:v", "1", join(dir, "small.png")]);
// One moving clip, 8 seconds.
ff(["-f", "lavfi", "-i", "mandelbrot=s=1280x720:rate=30:start_scale=1.2:end_scale=0.35:end_pts=240", "-t", "8", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "20", join(dir, "clip.mp4")]);
// A bed of music: two soft tones.
ff(["-f", "lavfi", "-i", "sine=f=220:d=12", "-f", "lavfi", "-i", "sine=f=330:d=12", "-filter_complex", "amix=inputs=2,volume=0.5,tremolo=f=2:d=0.4", "-c:a", "aac", join(dir, "music.m4a")]);
// For the creator test: a round logo with a clear edge, music with a beat every half second
// (the first 0.13 seconds in), and a clip that has a sound of its own.
ff(["-f", "lavfi", "-i", "color=c=0xf2b84b:s=400x400:d=1,format=rgba,geq=r='r(X,Y)':g='g(X,Y)':b='b(X,Y)':a='if(lt(hypot(X-200,Y-200),190),255,0)'", "-frames:v", "1", join(dir, "logo.png")]);
ff(["-f", "lavfi", "-i", "aevalsrc='0.8*sin(2*PI*70*t)*exp(-14*mod(t+0.5-0.13\\,0.5))+0.1*sin(2*PI*330*t)':s=44100:d=30", "-c:a", "aac", join(dir, "beat.m4a")]);
ff(["-f", "lavfi", "-i", "mandelbrot=s=1280x720:rate=30", "-f", "lavfi", "-i", "sine=f=440:d=6", "-t", "6", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "23", "-c:a", "aac", "-shortest", join(dir, "talk.mp4")]);
console.log(`media ready in ${dir}`);
