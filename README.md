# Reel Maker

A skill for AI agents that makes YouTube Shorts and Instagram Reels, and the same video in
square, 4:5, 5:4 or widescreen. You say what you want; it writes the script, voices it,
adds captions, moves your pictures and clips, and hands you a finished video. It works
with any agent that can run commands on your computer (Claude Code, Codex, Cursor, Gemini
CLI and others), and in a simpler form inside a plain chat app. Nothing paid: no subscription, no account, no key.

**English** · [full HD file](examples/three-views.mp4) · [reel file](examples/three-views.json) · [credits](examples/three-views-credits.txt)

https://github.com/user-attachments/assets/a1157a55-4190-4ae9-9c86-5bf2563be32f

**Hindi** · [2K, 60 fps, HDR file](examples/three-views-hi.mp4) · [reel file](examples/three-views-hi.json) · [credits](examples/three-views-hi-credits.txt)

https://github.com/user-attachments/assets/5c5725c9-3553-434b-a4fc-32ee7b46cb68

Press play: both have a voice and music. The players show smaller standard copies; the
linked files are the full ones.

Both samples have a voice and music. Their photos and music were found by the skill's own
search, under licences with no conditions (CC0 and public domain), and are credited.

## Use it in a chat app (ChatGPT, Claude, Gemini)

No coding tools needed. In a chat that can run code:

1. Paste this repository's link.
2. Drop your videos and photos (and music, or a voice recording, if you have them).
3. Say what you want: "Make a 20 second vertical reel from these, with captions."

The assistant follows [CHAT.md](CHAT.md) and edits your clips with one small script,
[chat/chat_video.py](chat/chat_video.py). If the assistant says it cannot fetch the
script, download that one file and drop it in the chat too.

Chat mode edits what you give it: shape, trims, transitions, titles, captions, zooms,
music. It has no generated voice-over, no media search and no HDR; those need the full
skill below. It runs on a computer and in this repository's tests; inside the three chat
apps it depends on what each app's sandbox allows, and Gemini's is the most limited.

## Contents

0. [Use it in a chat app](#use-it-in-a-chat-app-chatgpt-claude-gemini)
1. [Features](#features)
2. [What it is built with](#what-it-is-built-with)
3. [How it is put together](#how-it-is-put-together)
4. [Folder layout](#folder-layout)
5. [How it works, step by step](#how-it-works-step-by-step)
6. [Install](#install)
7. [Make your first reel](#make-your-first-reel)
8. [Things you can ask for](#things-you-can-ask-for)
9. [Finding pictures, clips and music](#finding-pictures-clips-and-music)
10. [What you get back](#what-you-get-back)
11. [The voice, and what "nothing paid" means](#the-voice-and-what-nothing-paid-means)
12. [Run it without an agent](#run-it-without-an-agent)
13. [When something goes wrong](#when-something-goes-wrong)
14. [What people use it for](#what-people-use-it-for)
15. [What it cannot do yet](#what-it-cannot-do-yet)
16. [Licence](#licence)

## Features

| | |
|---|---|
| **Just say what you want** | The agent writes the script, splits it into scenes and picks motion, transitions and captions. You never edit a file. |
| **Five shapes** | 9:16 vertical (Shorts, Reels), 16:9 wide (YouTube), 1:1 square, 4:5 and 5:4 (feed posts). |
| **Two sizes** | HD (short side 1080) or 2K (short side 1440), in every shape. |
| **Three speeds** | 24 (film look), 30 (standard) or 60 (smooth) frames a second. |
| **SDR and HDR** | SDR plays everywhere. HDR is HLG, 10-bit, for phones that show it. |
| **Voice-over in six languages** | English, Hindi, Hinglish, Telugu, Tamil and Malayalam, each in its own script (Hinglish in Roman letters). Free voices, male and female. |
| **Eight caption styles** | karaoke, pop, box, bar, outline, typewriter, marker, minimal. Every word is timed to the voice. |
| **Pictures that move** | zoom in, zoom out, pan four ways, drift. |
| **Twelve transitions** | cut, fade, dissolve, slide four ways, zoom, blur, wipe, iris, flash. Each scene can set how long its transition lasts. |
| **A cinematic look** | soft glow, darkened edges, film grain, a warm grade, floating dust or petals. Each part can be tuned or switched off. |
| **Camera moves you aim** | start on a face and pull back to the whole painting, or travel from one point to another. |
| **Serif and Sanskrit type** | a serif for Latin words and Tiro Devanagari for shlokas, both included. A verse keeps its line breaks. |
| **Words on screen** | rise, pop, type or fade in. |
| **Your own voice** | a recording per scene instead of the made voice, with captions timed to it by line. |
| **Quiet and sounds** | a hold after a line, and a bell, a drone or your own sound at any moment. |
| **Prompts for AI pictures** | one prompt per scene, all sharing one style line and fixed descriptions of who returns. You make the pictures in any image tool. |
| **Music** | your own track, lowered under the voice and faded out at the end. |
| **Finds media for you** | searches two free libraries for pictures, clips and music, and writes the credits. |
| **Asks when it is short** | before making anything it says what the reel lacks, so the agent can ask you. |
| **A check before hand-over** | wrong size, no voice, or captions off the frame: the reel is refused. |

## What it is built with

| Part | Job |
|---|---|
| Your AI agent (the skill) | understands the ask, writes the script and the reel file, runs the steps |
| Node.js | runs every step; no packages to install |
| A Chromium browser, hidden | draws every frame on a canvas: pictures, motion, transitions, text, captions |
| ffmpeg | reads your pictures and clips, encodes the video, mixes the sound |
| A Mac's own voices | English voice-over, made on the computer |
| edge-tts (through `uv`) | free neural voices: the Indian languages everywhere, and English on Windows and Linux |
| Openverse, Wikimedia Commons, Internet Archive | free libraries the search tool looks in; no account or key |

## How it is put together

```mermaid
flowchart LR
    A[You: what the reel<br/>should be] --> B[Agent writes<br/>script + reel file]
    B --> C{Plan:<br/>anything missing?}
    C -- yes --> D[Agent asks you,<br/>or finds free media]
    D --> B
    C -- no --> E[Voice:<br/>audio + word timings]
    E --> F[Timeline: scenes<br/>as long as the voice]
    F --> G[Browser draws<br/>every frame]
    G --> H[ffmpeg: SDR or HDR<br/>video + mixed sound]
    H --> I{Check}
    I -- pass --> J[reel.mp4 + cover<br/>+ captions + post text]
    I -- fail --> B
```

## Folder layout

```text
reel-maker/
├── README.md
├── AGENTS.md                         where any agent starts
├── .claude-plugin/marketplace.json   how Claude Code installs it
├── reel-maker/                       the skill
│   ├── SKILL.md                      what the agent reads
│   ├── references/reel-file.md       every field of a reel file
│   ├── scripts/
│   │   ├── make.mjs                  plan, voice, draw, encode, mix, check
│   │   ├── find.mjs                  search and take free media
│   │   ├── check.mjs                 the check every reel must pass
│   │   ├── narrate.swift             voice on a Mac
│   │   ├── narrate_edge.py           free neural voices
│   │   └── lib/                      timing rules, drawing page, HDR table, browser
│   ├── assets/fonts/                 the serif and Sanskrit typefaces (open licence)
│   └── selftest/                     test reels (English, Hindi, 2K, cinematic)
├── CHAT.md                           what an assistant in a chat app reads
├── chat/chat_video.py                the chat engine: one Python file
└── examples/                         sample reels and their reel files
```

## How it works, step by step

1. **You ask.** "Make a 30 second reel about three morning habits, in Hindi, with the
   photos in my Pictures folder."
2. **The agent writes the script as scenes.** One idea a scene, 3 to 5 seconds each, a hook
   first. It writes a small reel file that lists the scenes, what is said, what is shown.
3. **The plan step looks for gaps.** No pictures, one photo held too long, a clip shorter
   than its scene, a picture too small for 2K, too long for Shorts. The agent tells you and
   asks, or offers to find free media.
4. **The voice is made.** Each scene is spoken, and the voice reports when each word
   starts. Scenes last exactly as long as their voice.
5. **Every frame is drawn.** A hidden browser draws the pictures with their motion, the
   transitions between scenes, the words on screen and the captions, word by word.
6. **The video is encoded.** H.264 for SDR, or 10-bit HEVC in HLG for HDR.
7. **The sound is mixed.** Voices at their moments, music dipped under them, levelled
   for phones.
8. **The reel is checked.** Size, frame rate, colour marking, length, an audible voice,
   captions that fit. A reel that fails is not handed over.
9. **You get the files** and upload the reel yourself.

## Install

You need four things on the computer.

| Need | macOS | Windows | Linux |
|---|---|---|---|
| Node.js 18+ | `brew install node` | `winget install OpenJS.NodeJS` | `sudo apt install nodejs` |
| ffmpeg | `brew install ffmpeg` | `winget install ffmpeg` | `sudo apt install ffmpeg` |
| Chrome, Edge, Brave or Chromium | usually there already | usually there already | `sudo apt install chromium` |
| uv (for the free neural voices) | `brew install uv` | `winget install astral-sh.uv` | see [uv's install page](https://docs.astral.sh/uv/) |

For the Indian languages on Linux also install their typefaces: `sudo apt install fonts-noto-core`.

Then give the skill to your agent.

**Claude Code**

```
/plugin marketplace add suryansh-raven-dev/reel-maker
```

```
/plugin install reel-maker@reel-maker
```

To update later, run `/plugin marketplace update reel-maker`.

**Any other agent** (Codex, Cursor, Gemini CLI, Copilot, Windsurf and the like)

```bash
git clone https://github.com/suryansh-raven-dev/reel-maker
```

Open the cloned folder in your agent and ask for a reel. The agent reads
[AGENTS.md](AGENTS.md), which sends it to the skill's instructions. If your agent has its
own skills folder, you can copy the inner `reel-maker` folder there instead.

**A plain chat app** (ChatGPT, Claude, Gemini): see
[Use it in a chat app](#use-it-in-a-chat-app-chatgpt-claude-gemini).

## Make your first reel

Say what you want, in your own words:

> Make a 30 second reel about three morning habits. Use the photos in ~/Pictures/morning.

The agent will:

1. Write the script and show it to you.
2. Tell you if the reel is short of pictures or clips, and ask for more or offer to find some.
3. Make the reel (about 20 seconds of work for HD; about a minute for 2K at 60 with HDR).
4. Hand you the video and the files beside it.

## Things you can ask for

| Say | You get |
|---|---|
| "in Hindi" / write to it in Hindi | Hindi voice, Devanagari captions and words |
| "in Hinglish" | Hindi voice, captions in Roman letters ("Kal se start karo") |
| "in Telugu" / "in Tamil" / "in Malayalam" | that language's voice, captions in its own letters |
| "square" / "for the feed" | 1:1 |
| "widescreen" / "a YouTube video" | 16:9 |
| "an Instagram post" / "4 by 5" | 4:5 |
| "5 by 4" | 5:4 |
| "2K" / "sharper" | short side 1440 instead of 1080 |
| "cinematic" / "devotional" / "like a film" | the cinematic look: glow, grain, warm grade, dust, serif type, slow dissolves; 24 frames a second |
| "start on the face and pull back" | a camera move on that scene |
| "with petals" / "no grain" / "warmer" | that part of the look changed |
| "use my recording for the verse" + a file | your voice on that scene, captions from the words you give |
| "pause after each line" | a hold of quiet after the voice |
| "a bell at the start" / "a drone under the verse" | that sound, placed there |
| "write image prompts for the scenes" | a prompts sheet: one style, one prompt per scene, sized and shaped for the reel |
| "show the shloka" | the verse in Sanskrit type, line by line |
| "smooth" / "60 fps" | 60 frames a second |
| "HDR" | HLG, 10-bit |
| "one word at a time captions" | the pop style |
| "no captions" | none on the picture; the captions file is still written |
| "no voice" | words and pictures only |
| "with this music" + a file | your track under the voice |
| "a male voice" / "an Indian English voice" | another free voice |
| "find me some pictures of X" | a search of the free libraries |

## Finding pictures, clips and music

When you have no media for a scene, the agent can look in **Openverse** and **Wikimedia
Commons**. Both are free and need no account or key. For music it lists composed tracks
first, mostly from **Jamendo**, and also searches **Free Music Archive** through the
Internet Archive's copy of it.

1. The agent searches for each scene's subject and looks at the previews.
2. It shows you its picks, with the author and the licence in plain words. Nothing is
   taken until you choose.
3. The chosen files are downloaded, and their credits are written to
   `<name>-credits.txt` and into the post text.

Only licences that allow a public, edited video are kept:

| Licence | What it asks |
|---|---|
| CC0, public domain | nothing |
| CC BY | name the author (paste the credits in your post's description) |
| CC BY-SA | name the author, and share your reel under the same licence |

Ask for "no conditions" and it searches CC0 and public domain only. The libraries are
strong on places, nature, objects and history; they are thin on polished stock video and
on music.

## What you get back

| File | What it is |
|---|---|
| `<name>.mp4` | the reel |
| `<name>-cover.jpg` | a cover picture from the first scene |
| `<name>.srt` | the captions as a file, for YouTube's caption upload |
| `<name>-post.txt` | title, caption and hashtags to paste when you post |
| `<name>-credits.txt` | credits for found media (only when the reel uses any) |

## The voice, and what "nothing paid" means

- **On a Mac**, English uses a natural voice installed on the computer. Nothing leaves it.
- **Hindi, Hinglish, Telugu, Tamil, Malayalam, and every voice on Windows and Linux**, uses Microsoft's free read-aloud
  voices through the open-source `edge-tts` package. It needs internet and sends only the
  narration text. There is no account, key or bill.
- **Fully offline** is possible on a Mac; the offline Hindi voice is basic.

## Run it without an agent

```bash
node reel-maker/selftest/media.mjs
```

```bash
node reel-maker/scripts/make.mjs reel-maker/selftest/reel.json --plan
```

```bash
node reel-maker/scripts/make.mjs reel-maker/selftest/reel.json --out reel.mp4
```

```bash
node reel-maker/scripts/find.mjs "waterfall in forest" --kind video
```

Every field of a reel file is in [reel-maker/references/reel-file.md](reel-maker/references/reel-file.md).

## When something goes wrong

| You see | Do this |
|---|---|
| "ffmpeg is not installed" | install ffmpeg (table above) |
| "No Chromium browser found" | install Chrome, or set `DEMO_BROWSER` to your browser's program file |
| "The edge-tts package is missing" | install `uv`, or run `pip install edge-tts` |
| "the voice service did not answer" | check the internet connection and run again |
| Words show as empty boxes / "no typeface for Devanagari" (or Telugu, Tamil, Malayalam) | Linux: `sudo apt install fonts-noto-core` |
| "The HDR picture could not be encoded" | your ffmpeg lacks HEVC; ask for SDR, or install a full ffmpeg build |
| HDR looks washed out | the player or app does not show HDR; watch it on a phone, or ask for SDR |
| "Nothing reusable found" in a search | use plainer, broader English words |
| `check FAIL` | read the failed line; the agent fixes the reel file and runs again |

## What people use it for

- Tips and how-to shorts
- Product and feature teasers
- Quotes and facts
- Travel and photo stories
- Lessons and explainers, in English or an Indian language
- Announcements and event recaps

## What it cannot do yet

- HDR is made from standard pictures placed in HLG with highlights gently lifted. It is
  real HDR video, but it does not add detail your pictures never had.
- It does not post to YouTube or Instagram. You upload the file yourself.
- One voice and one caption style per reel. Six languages: English, Hindi, Hinglish,
  Telugu, Tamil, Malayalam.
- Offline voices on Windows and Linux.
- It writes prompts for pictures but makes no pictures: you run them in an image tool
  yourself and save the results.
- No Sanskrit voice: a shloka needs your own recording. The Hindi voice can read it, but
  mispronounces it.
- Captions on your own recording are timed by line and length, not by listening. Give
  the second each line starts when one drifts.
- The built-in bell and drone are simple tones. A real bell or flute is found with the
  search, or is your own file.
- A camera move is aimed by the agent looking at the picture; it does not find faces by itself.

## Licence

MIT licence. See [SECURITY.md](SECURITY.md) for what the skill does on your computer.

The two typefaces in `reel-maker/assets/fonts/` are not MIT: Judson and Tiro Devanagari
Sanskrit are under the SIL Open Font License 1.1, and their licence texts sit beside them.
