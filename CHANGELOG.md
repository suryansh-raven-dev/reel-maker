# Changes

## 1.8.1

- **The default voice is a deep, calm male voice at a slow narration pace**, in every
  language (Christopher, Madhur, Mohan, Valluvar, Midhun), a little slower and lower than
  the voice's own. `rate` and the new `pitch` change it; a voice named in the reel keeps
  its own pitch. On a Mac, a male Siri voice is used when one is installed.

## 1.8.0

For people who run a channel.

- **A brand file** (`brand.json`): colours, captions, look, voice, logo, handle and end
  card, saved once and applied to every reel made in that folder.
- **A watermark**: the logo and handle in a corner of every frame.
- **An end card**: a closing scene with the logo, a line and the handle, added by itself.
- **A designed cover**: one picture from the reel under a large title (`cover`).
- **Drafts**: `--draft` makes a small quick copy; `--scene <id>` makes one scene alone;
  a voice whose words did not change is not made again.
- **Several shapes in one go**: `--shape 9:16,1:1`, or `shapes` in the reel or brand file.
- **A series**: `series.mjs` makes many matching reels from one template and a list.
- **A clip's own sound** (`clipSound`), **speed** (`speed`) and **an end cut** (`mediaEnd`).
- **Two or more voices** in one reel (`speakers`, `speaker`).
- **Stressed words**: `*word*` takes the accent colour in captions and on-screen words.
- **On the beat**: `"beat": true` in `music` lands scene changes on the music's beat.
- **Script notes** in the plan: a long or greeting opening, no words in the first scene,
  too many words on screen, a scene that drags, no ending.
- **One-step setup**: `setup.sh` and `setup.ps1` install what is missing; `--doctor`
  says what is ready.

## 1.7.0

- Prompts for AI pictures: `art` on the reel (one style line, fixed descriptions of who
  returns) and on each scene (what its picture shows). `make.mjs --prompts` writes a
  sheet with one prompt per scene, shaped and sized for the reel, with room left for the
  words. It makes no pictures; `--plan` says which are still missing.

## 1.6.0

- Your own recorded voice on any scene (`voice`), trimmed and levelled, with captions
  timed by line (`lineStarts` for exact starts).
- A Sanskrit option (`"language": "sa"`). No free Sanskrit voice exists, so the Hindi
  voice reads it and the plan asks for a recording instead.
- `hold`: quiet after a spoken line, per scene or for the whole reel.
- `sounds`: a built-in bell or drone, or your own file, at a scene or a moment.
- The search finds short sounds (`--kind sound`).
- A still picture with a camera move may be held longer before the plan asks about it.

## 1.5.0

- A cinematic look, `"look": "cinematic"`: soft glow, darkened edges, film grain, a warm
  grade and floating dust or petals. `effects` tunes or switches off each part.
- Camera moves you aim: `camera` says where on the picture a scene starts and ends
  ("start on the face, pull back to the whole painting").
- Serif and Sanskrit type, included: Judson and Tiro Devanagari Sanskrit (`"type":
  "serif"`). Words on screen keep their line breaks, for verses.
- A `dissolve` transition with a soft light, and `transitionSeconds` on any scene.
- The check proves the look is in the picture and the typefaces were used.

## 1.4.0

- The music search reaches more music. Composed tracks are listed before sound effects
  and field recordings, Jamendo's tracks are named as such, and Free Music Archive is
  searched through the Internet Archive's copy of it. Sounds under 15 seconds are left
  out. Still no account or key.
- Music results in `picks.html` have a player, and a credit carries the licence link.

## 1.3.0

- Four more languages: Hinglish (Roman letters, read by the Hindi voice), Telugu, Tamil
  and Malayalam, each with free male and female voices and captions in its own script.

## 1.2.0

- Chat mode: paste the repository link and drop clips in ChatGPT, Claude or Gemini. The
  assistant follows `CHAT.md` and edits them with `chat/chat_video.py` (Python, Pillow
  and ffmpeg): shapes, trims, transitions, titles, captions, zooms, music.

## 1.1.1

- New samples made from real photos and music found by the skill's own search, with
  voice and music.

## 1.1.0

- Five shapes: 9:16 (default), 16:9, 1:1, 4:5 and 5:4, each in HD or 2K. Say "square" or
  "widescreen", or set `"shape"` in the reel file.
- Finds media for you: `find.mjs` searches Openverse and Wikimedia Commons (free, no
  account, no key) for pictures, video clips and music under licences that allow a
  public, edited video. Nothing is taken until you pick it, and every file taken is
  credited in `<name>-credits.txt` and in the post text.

## 1.0.0

- First release: vertical reels from a reel file, with voice-over in English and Hindi,
  eight caption styles, eight picture motions, eleven transitions, five text animations,
  optional music that dips under the voice, HD and 2K, 24, 30 and 60 frames a second,
  SDR (H.264) and HDR (HLG, 10-bit HEVC), a planning step that says what to ask the user
  for, and a check every reel must pass.
