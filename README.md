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

**Devotional, the cinematic look** · [full HD file](examples/gita-2-47.mp4) · [reel file](examples/gita-2-47.json) · [cover](examples/gita-2-47-cover.jpg) · [credits](examples/gita-2-47-credits.txt)

https://github.com/user-attachments/assets/a02a3f5c-eda7-4293-b4a2-9dabb0d752d1

**Calm, in the default voice** · [full HD file](examples/slow-down.mp4) · [reel file](examples/slow-down.json) · [cover](examples/slow-down-cover.jpg) · [credits](examples/slow-down-credits.txt)

https://github.com/user-attachments/assets/815c6c8b-870b-401d-9af9-99fbff95f621

**Motion graphics** · [full HD file](examples/more-stars.mp4) · [reel file](examples/more-stars.json) · [cover](examples/more-stars-cover.jpg) · [credits](examples/more-stars-credits.txt)

https://github.com/user-attachments/assets/59278250-fe31-440a-89e7-9e7f8666450b

Press play: all five have sound. The first two players show smaller standard copies; the
linked files are the full ones. Their photos, the painting and the music were found by the
skill's own search, under licences with no conditions (CC0 and public domain), and are
credited. In the devotional sample the verse is shown, not spoken: a shloka needs your
own voice. The calm sample is what you get when you name no voice: a deep, slow male
voice.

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
1. [Install](#install)
2. [Make your first reel](#make-your-first-reel)
3. [Things you can ask for](#things-you-can-ask-for)
4. [Your channel's brand](#your-channels-brand)
5. [Drafts, changes and a series](#drafts-changes-and-a-series)
6. [Finding pictures, clips and music](#finding-pictures-clips-and-music)
7. [What you get back](#what-you-get-back)
8. [The voice, and what "nothing paid" means](#the-voice-and-what-nothing-paid-means)
9. [Features](#features)
10. [What people use it for](#what-people-use-it-for)
11. [What it cannot do yet](#what-it-cannot-do-yet)
12. [When something goes wrong](#when-something-goes-wrong)
13. [How it works, step by step](#how-it-works-step-by-step)
14. [What it is built with](#what-it-is-built-with)
15. [How it is put together](#how-it-is-put-together)
16. [Folder layout](#folder-layout)
17. [Run it without an agent](#run-it-without-an-agent)
18. [Licence](#licence)

Sections 13 to 17 are for people who want to see how it is built.

## Install

**1. Give the skill to your agent.**

Claude Code:

```
/plugin marketplace add suryansh-raven-dev/reel-maker
```

```
/plugin install reel-maker@reel-maker
```

To update later, run `/plugin marketplace update reel-maker`.

Any other agent (Codex, Cursor, Gemini CLI, Copilot, Windsurf and the like):

```bash
git clone https://github.com/suryansh-raven-dev/reel-maker
```

Open the cloned folder in your agent. The agent reads [AGENTS.md](AGENTS.md), which sends
it to the skill's instructions. If your agent has its own skills folder, you can copy the
inner `reel-maker` folder there instead.

**2. Say "set up Reel Maker".**

The agent checks the computer and installs what is missing, showing each command first.
Nothing already installed is touched. You can also run the setup yourself, from the
cloned folder. On a Mac or Linux:

```bash
sh reel-maker/scripts/setup.sh
```

On Windows:

```bash
powershell -ExecutionPolicy Bypass -File reel-maker/scripts/setup.ps1
```

To see what is ready without installing anything:

```bash
node reel-maker/scripts/make.mjs --doctor
```

What the setup installs, if you would rather do it by hand:

| Need | macOS | Windows | Linux |
|---|---|---|---|
| Node.js 18+ | `brew install node` | `winget install OpenJS.NodeJS.LTS` | `sudo apt install nodejs` |
| ffmpeg | `brew install ffmpeg` | `winget install Gyan.FFmpeg` | `sudo apt install ffmpeg` |
| Chrome, Edge, Brave or Chromium | usually there already | usually there already | `sudo apt install chromium` |
| uv (for the free neural voices) | `brew install uv` | `winget install astral-sh.uv` | see [uv's install page](https://docs.astral.sh/uv/) |

For the Indian languages on Linux the setup also installs their typefaces
(`sudo apt install fonts-noto-core`).

**A plain chat app** (ChatGPT, Claude, Gemini) needs none of this: see
[Use it in a chat app](#use-it-in-a-chat-app-chatgpt-claude-gemini).

## Make your first reel

Say what you want, in your own words:

> Make a 30 second reel about three morning habits. Use the photos in ~/Pictures/morning.

The agent will:

1. Write the script and show it to you.
2. Tell you if the reel is short of pictures or clips, and ask for more or offer to find some.
3. Show you a quick draft when the reel is long or new to you (a few seconds of work).
4. Make the reel (about 20 seconds of work for HD; about a minute for 2K at 60 with HDR).
5. Hand you the video and the files beside it.

## Things you can ask for

| Say | You get |
|---|---|
| "in Hindi" / write to it in Hindi | Hindi voice, Devanagari captions and words |
| "in Hinglish" | Hindi voice, captions in Roman letters ("Kal se start karo") |
| "in Telugu" / "in Tamil" / "in Malayalam" | that language's voice, captions in its own letters |
| "my channel is @name, and here is my logo" | saved once as your brand: on every reel after, with no need to say it again |
| "end with follow for more" | an end card with your logo, the line and your handle |
| "make a cover that says ..." | a designed cover picture with that title |
| "show me a quick draft" | a small copy in a few seconds, before the real one |
| "change scene 3" | that scene alone to check, then the reel |
| "for Reels and for the feed" | the same reel in 9:16 and 1:1, in one go |
| "make one for each of these ten tips" | a series of matching reels |
| "keep the clip's own sound" | the clip's sound stays, at the level of the voice |
| "caption what I say in this clip" | the clip is listened to and captioned word by word with what you say |
| "cut the pauses and ums" | silences and fillers cut out of your talking clip, the rest joined |
| "keep my face in the frame" | a wide clip in a tall reel follows your face instead of showing the middle |
| "turn this talk into Shorts" + a long recording | a transcript with the best moments marked, then one reel per moment you pick |
| "slow motion" / "speed it up" / "cut the clip at 4 seconds" | the clip slowed, sped up or cut |
| "two voices" / "a conversation" | a second voice on the scenes you choose |
| "make the word 'water' stand out" | that word in your accent colour, in captions and on screen |
| "circle the peak" / "point an arrow at the door" | a circle, arrow or box drawn onto the picture, with a short label |
| "put her name on screen" | a name strap that slides in: a name and a line under it |
| "5 tips, numbered" | each step's number over its words, and bars showing how far along |
| "show 72% as a big number" | a number that counts up, with what it measures and a bar that fills |
| "a quote from Seneca" | a quote card: the words line by line, and who said it |
| "end with a follow button" / "ask them to subscribe" | a button that lands and is tapped on screen |
| "a heart when I say love" / "a fire emoji there" | an icon or emoji that pops in on that word |
| "before and after" / "a small clip in the corner" | two pictures in one scene: stacked, side by side, or one small in a corner |
| "start with my logo" | your logo and name, animated, before the first scene |
| "cut on the beat" | scene changes land on the music's beat |
| "square" / "for the feed" | 1:1 |
| "widescreen" / "a YouTube video" | 16:9 |
| "an Instagram post" / "4 by 5" | 4:5 |
| "5 by 4" | 5:4 |
| "2K" / "sharper" | short side 1440 instead of 1080 |
| "cinematic" / "devotional" / "like a film" | the cinematic look: glow, grain, warm grade, dust, serif type, slow dissolves; 24 frames a second |
| "professional" / "motion graphics style" / "loud and punchy" / "documentary" / "vintage" | a named look: colours, captions, type, transitions and effects chosen together |
| "show these numbers as a chart" | bars that rise one by one, or a line that draws itself |
| "show how it works" / "the steps" | a diagram: boxes that appear in order, joined by arrows |
| "show this code" | a code card, lines typed in, the line that matters highlighted |
| "there's background noise" / "clean up my audio" | hiss, hum and fan noise taken out of your recording or clip |
| "a whoosh on the transitions" / "a pop when the number lands" | sound effects, made on your computer |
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

## Your channel's brand

Tell the agent your channel's name, logo and colours once. It saves them in a small file,
`brand.json`, in the folder where your reels are made, and every reel made there carries
them from then on:

- **Your logo and handle** in a corner of every frame.
- **Your colours, caption style, look and voice**, without asking again.
- **An end card** that closes each reel with your logo, a line such as "Follow for
  more", and your handle.

A reel can still differ: what you ask for in that reel wins over the brand. Ask for "a
cover that says ..." and the cover becomes one picture from the reel under a large title,
made to be read small, in place of a plain frame.

## Drafts, changes and a series

- **A draft first.** "Show me a draft" makes a small copy in a few seconds. It is for
  looking, not posting.
- **Changing a reel.** Say what to change. The agent re-makes that one scene for you to
  check, then the whole reel. Voices whose words did not change are not made again.
- **Every shape at once.** "For Reels and the feed" gives one file per shape from one run.
- **A series.** Give a list ("these ten tips", "one verse each") and every reel is made
  from the same template, so they match. Each is checked, and the run lists which passed.

## Finding pictures, clips and music

When you have no media for a scene, the agent can look in **Openverse**, **Wikimedia
Commons**, **NASA's image and video library** and the **Internet Archive's** public-domain
and Creative Commons films (real space, science and historical footage). All are free and
need no account or key. For music it lists composed tracks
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
| `<name>-cover.jpg` | a cover picture: designed, with your title, when you ask for a cover; otherwise a frame from the first scene |
| `<name>-9x16.mp4`, `<name>-1x1.mp4` | one file per shape, when you ask for several |
| `<name>-draft.mp4` | a draft, when you ask for one |
| `<name>.srt` | the captions as a file, for YouTube's caption upload |
| `<name>-post.txt` | title, caption and hashtags to paste when you post |
| `<name>-credits.txt` | credits for found media (only when the reel uses any) |

## The voice, and what "nothing paid" means

- **The default voice is a deep, calm male voice at a slow narration pace**, in every
  language: Christopher in English, Madhur in Hindi and Hinglish, Mohan in Telugu,
  Valluvar in Tamil, Midhun in Malayalam. Ask for "a female voice", "a faster voice" or
  any voice by name to change it.
- **On a Mac**, English uses a natural voice installed on the computer when it has a male
  one (or when you ask for a Mac voice). Nothing leaves it.
- **Hindi, Hinglish, Telugu, Tamil, Malayalam, and every voice on Windows and Linux**, uses Microsoft's free read-aloud
  voices through the open-source `edge-tts` package. It needs internet and sends only the
  narration text. There is no account, key or bill.
- **Fully offline** is possible on a Mac; the offline Hindi voice is basic.

## Features

| | |
|---|---|
| **Just say what you want** | The agent writes the script, splits it into scenes and picks motion, transitions and captions. You never edit a file. |
| **Five shapes** | 9:16 vertical (Shorts, Reels), 16:9 wide (YouTube), 1:1 square, 4:5 and 5:4 (feed posts). |
| **Two sizes** | HD (short side 1080) or 2K (short side 1440), in every shape. |
| **Three speeds** | 24 (film look), 30 (standard) or 60 (smooth) frames a second. |
| **SDR and HDR** | SDR plays everywhere. HDR is HLG, 10-bit, for phones that show it. |
| **Voice-over in six languages** | English, Hindi, Hinglish, Telugu, Tamil and Malayalam, each in its own script (Hinglish in Roman letters). Free voices, male and female; a deep, slow male voice unless you ask otherwise. |
| **Eight caption styles** | karaoke, pop, box, bar, outline, typewriter, marker, minimal. Every word is timed to the voice. |
| **Pictures that move** | zoom in, zoom out, pan four ways, drift. |
| **Twelve transitions** | cut, fade, dissolve, slide four ways, zoom, blur, wipe, iris, flash. Each scene can set how long its transition lasts. |
| **A cinematic look** | soft glow, darkened edges, film grain, a warm grade, floating dust or petals. Each part can be tuned or switched off. |
| **Seven named looks** | plain, cinematic, clean (professional), flat (motion graphics), bold, documentary and vintage: each sets colours, caption style, type, transitions and effects together. Try another with one word. |
| **Camera moves you aim** | start on a face and pull back to the whole painting, or travel from one point to another. |
| **Serif and Sanskrit type** | a serif for Latin words and Tiro Devanagari for shlokas, both included. A verse keeps its line breaks. |
| **Words on screen** | rise, pop, type or fade in. |
| **Your own voice** | a recording per scene instead of the made voice, with captions timed to it by line. |
| **Quiet and sounds** | a hold after a line, and a bell, a drone or your own sound at any moment. |
| **Sound effects** | whoosh, pop, click, ding, rise, boom, tick and typing, made on your computer (nothing to credit), and an optional whoosh on every moving transition. |
| **Background noise out** | hiss, hum, a fan or traffic taken out of your recording or a clip's sound, set to the noise measured in it; the check reports the level before and after. |
| **Prompts for AI pictures** | one prompt per scene, all sharing one style line and fixed descriptions of who returns. You make the pictures in any image tool. |
| **Music** | your own track, lowered under the voice and faded out at the end. Scene changes can land on its beat. |
| **Finds media for you** | searches free libraries (Openverse, Wikimedia Commons, NASA, the Internet Archive's films, Free Music Archive) for pictures, clips, music and short sounds, and writes the credits. |
| **Your brand on every reel** | logo, handle, colours, captions, look and voice saved once; a watermark and an end card on each reel. |
| **A designed cover** | one picture from the reel under a large title, made to be read small. |
| **Drafts and quick changes** | a small draft in seconds, one scene alone, and voices reused when the words did not change. |
| **Several shapes at once** | one run, one file per shape. |
| **A series** | many matching reels from one template and a list. |
| **Your clips, your way** | keep a clip's own sound, slow it down, speed it up, cut where it ends. |
| **Captions from your own speech** | a clip of you talking is listened to on your computer and captioned word by word, in any caption style. Free, nothing sent out. |
| **Tidy a talking clip** | silences and "um"s cut out, the rest joined, captions kept in step. |
| **Your face in the frame** | a wide clip in a tall reel finds your face and follows it. |
| **A long recording into Shorts** | a talk, webinar or podcast is listened to, written out as numbered sentences with the best moments marked, and cut into one reel per moment, each on sentence edges. |
| **Two voices** | a second voice for chosen scenes, for a question and an answer. |
| **Stressed words** | a word you choose takes your accent colour, in captions and on screen. |
| **Motion graphics** | callouts drawn on the picture, name straps, step numbers, counting numbers, quote cards, tapped buttons, icon and emoji pops, split screens, and a logo opener. Each can arrive on a spoken word. |
| **Charts, diagrams and code** | bar and line charts that build up, step diagrams joined by arrows (a loop for a cycle), and code cards with coloured, highlighted lines, for explainers. Each fits itself between the words and the captions in every shape. |
| **Clear of the apps' buttons** | on a vertical reel, captions, words and graphics are kept out of the top, bottom and right-hand strips where Shorts, Reels and TikTok draw their own buttons, and the reel is refused if one sits there. |
| **Notes on the script** | the plan flags a long or greeting opening, a first scene with no words, too many words on screen, a scene that drags. |
| **Asks when it is short** | before making anything it says what the reel lacks, so the agent can ask you. |
| **A check before hand-over** | wrong size, no voice, captions off the frame, a graphic that did not draw, or words under the apps' buttons: the reel is refused. |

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
- One caption style per reel. Six spoken languages: English, Hindi, Hinglish, Telugu,
  Tamil, Malayalam. Sanskrit is shown in its own type, and spoken only from your recording.
- No offline voice on Windows or Linux: the voice there needs internet.
- Listening to a clip is exact on clear speech in one language. Music under the voice,
  people talking over each other or rare names make the captions less exact: look at the
  draft. Moments for a long recording are suggested by simple rules (length, a hook at
  the start); your agent reads the transcript and picks.
- Tidying cuts on the words' times, so a jump can be seen in the picture and a cut heard
  over steady background sound. It suits a person talking to camera.
- Noise clean-up removes steady noise (hiss, hum, a fan) well, and a passing car or a
  voice in the next room less well. A strong setting can make a voice sound thinner.
- Charts are bar and line only, drawn from numbers you give; no pie charts, maps or
  tables. Code cards colour by simple rules, not a full language reader.
- The built-in sound effects are made from tones and noise: clear and free, but simple
  next to a recorded effect.
- The face finder needs a face turned to the camera; otherwise the picture stays centred.
- A change re-makes the picture. A draft and a single scene are the quick ways to look.
- Cuts on the beat need music with a steady pulse. The beat is measured from the music;
  the tool does not listen to how the result feels.
- The script notes look at the shape of the writing (length, a greeting, words on
  screen). They do not judge whether a hook is a good idea.
- A cover is a title over one picture from the reel. It does not draw separate cover art.
- It writes prompts for pictures but makes no pictures: you run them in an image tool
  yourself and save the results.
- No Sanskrit voice: a shloka needs your own recording. The Hindi voice can read it, but
  mispronounces it.
- Captions on your own recording are timed by line and length, not by listening. Give
  the second each line starts when one drifts.
- The built-in bell and drone are simple tones. A real bell or flute is found with the
  search, or is your own file.
- A camera move is aimed by the agent looking at the picture. Only `"focus": "face"` on a
  video finds a face by itself.
- A callout is aimed the same way, and does not follow something that moves in a video:
  it stays where it is put.
- The strips kept clear of the apps' buttons are the margins most published measurements
  agree on, not figures from the apps, which publish none for ordinary posts and move
  their buttons from time to time.
- A button's word is in English unless you give another. An emoji needs an emoji typeface
  on the computer; the built-in icons need nothing.
- Motion graphics are in the full skill only, not in chat mode.

## When something goes wrong

| You see | Do this |
|---|---|
| not sure what is missing | say "set up Reel Maker", or run `node reel-maker/scripts/make.mjs --doctor` |
| "ffmpeg is not installed" | install ffmpeg (table above) |
| "No Chromium browser found" | install Chrome, or set `DEMO_BROWSER` to your browser's program file |
| "The edge-tts package is missing" | install `uv`, or run `pip install edge-tts` |
| "the voice service did not answer" | check the internet connection and run again |
| Words show as empty boxes / "no typeface for Devanagari" (or Telugu, Tamil, Malayalam) | Linux: `sudo apt install fonts-noto-core` |
| "The HDR picture could not be encoded" | your ffmpeg lacks HEVC; ask for SDR, or install a full ffmpeg build |
| HDR looks washed out | the player or app does not show HDR; watch it on a phone, or ask for SDR |
| "Nothing reusable found" in a search | use plainer, broader English words |
| `check FAIL` | read the failed line; the agent fixes the reel file and runs again |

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

## What it is built with

| Part | Job |
|---|---|
| Your AI agent (the skill) | understands the ask, writes the script and the reel file, runs the steps |
| Node.js | runs every step; no packages to install |
| A Chromium browser, hidden | draws every frame on a canvas: pictures, motion, transitions, text, captions |
| ffmpeg | reads your pictures and clips, encodes the video, mixes the sound |
| A Mac's own voices | English voice-over, made on the computer |
| edge-tts (through `uv`) | free neural voices: the Indian languages everywhere, and English on Windows and Linux |
| faster-whisper (through `uv`) | listens to a clip on your computer: captions from what is said, tidying, long recordings into clips (MIT licence) |
| OpenCV (through `uv`) | finds the speaker's face to keep it in the frame (Apache licence) |
| Openverse, Wikimedia Commons, NASA, Internet Archive | free libraries the search tool looks in; no account or key |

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
│   │   ├── series.mjs                many reels from one template
│   │   ├── clips.mjs                 a long recording into short clips
│   │   ├── hear.py, faces.py         listening to a clip, finding a face
│   │   ├── setup.sh, setup.ps1       installs what the computer is missing
│   │   ├── find.mjs                  search and take free media
│   │   ├── check.mjs                 the check every reel must pass
│   │   ├── narrate.swift             voice on a Mac
│   │   ├── narrate_edge.py           free neural voices
│   │   └── lib/                      timing rules, drawing page, HDR table, browser
│   ├── assets/fonts/                 the serif and Sanskrit typefaces (open licence)
│   └── selftest/                     test reels (English, Hindi, 2K, cinematic, a branded creator reel, a series, motion graphics, a talking clip)
├── CHAT.md                           what an assistant in a chat app reads
├── chat/chat_video.py                the chat engine: one Python file
└── examples/                         sample reels and their reel files
```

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
node reel-maker/scripts/make.mjs reel-maker/selftest/creator/reel.json --draft
```

```bash
node reel-maker/scripts/series.mjs reel-maker/selftest/creator/series.json
```

```bash
node reel-maker/scripts/find.mjs "waterfall in forest" --kind video
```

Every field of a reel file is in [reel-maker/references/reel-file.md](reel-maker/references/reel-file.md).

## Licence

MIT licence. See [SECURITY.md](SECURITY.md) for what the skill does on your computer.

The two typefaces in `reel-maker/assets/fonts/` are not MIT: Judson and Tiro Devanagari
Sanskrit are under the SIL Open Font License 1.1, and their licence texts sit beside them.
