# Reel Maker

A skill for Claude that makes YouTube Shorts and Instagram Reels. You say what you want;
it writes the script, voices it, adds captions, moves your pictures and clips, and hands
you a finished vertical video. Nothing paid: no subscription, no account, no key.

| English, HD, SDR | Hindi, 2K, 60 fps, HDR |
|---|---|
| ![English sample](examples/three-habits.gif) | ![Hindi sample](examples/three-habits-hi.gif) |
| [video with sound](examples/three-habits.mp4) · [reel file](examples/three-habits.json) | [video with sound](examples/three-habits-hi.mp4) · [reel file](examples/three-habits-hi.json) |

The previews are silent and small; the videos have the voice. The pictures in these two
samples are drawn by the test itself, so the repository holds nobody's photos.

## What you get

- **Size:** HD (1080 x 1920) or 2K (1440 x 2560), always vertical 9:16.
- **Smoothness:** 24, 30 or 60 frames a second.
- **Colour:** SDR (plays everywhere) or HDR (HLG, 10-bit).
- **Voice-over:** English and Hindi, spoken from Devanagari. Free voices, several to pick from.
- **Captions:** eight styles, each word timed to the voice: karaoke, pop, box, bar,
  outline, typewriter, marker, minimal. Or none. A captions file (`.srt`) is always written.
- **Motion:** every picture moves: zoom in, zoom out, pan four ways, drift.
- **Transitions:** cut, fade, slide four ways, zoom, blur, wipe, iris, flash.
- **Words on screen:** rise, pop, type or fade in.
- **Music:** your own track, lowered under the voice and faded out.
- **Extras:** a cover picture and a text file with the title, caption and hashtags.
- **It asks when it is short.** Before making anything it works out what the reel lacks
  (no pictures, one photo held too long, a clip shorter than its scene, a picture too
  small for 2K) and Claude asks you for it.
- **A check before hand-over.** A reel that is the wrong size, silent, or has captions
  running off the frame is refused.

## Start

In Claude Code:

```
/plugin marketplace add suryansh-raven-dev/reel-maker
/plugin install reel-maker@reel-maker
```

Then say what you want:

> Make a 30 second reel about three morning habits, in Hindi. Use the photos in ~/Pictures/morning.

You need `node`, `ffmpeg`, and Chrome (or Edge, Brave, Chromium) on the computer. For the
free neural voices also `uv` (or `pip install edge-tts`).

## The voice, and what "nothing paid" means

- **On a Mac**, English uses a natural voice installed on the computer. Nothing leaves it.
- **Hindi, and every voice on Windows and Linux**, uses Microsoft's free read-aloud
  voices through the open-source `edge-tts` package. It needs internet and sends only the
  narration text. There is no account, key or bill.
- **Fully offline** is possible on a Mac (`"offline": true`); the offline Hindi voice is
  basic.

## What it cannot do yet

- HDR is made from standard pictures placed in HLG with highlights gently lifted. It is
  real HDR video, but it does not add detail your pictures never had.
- It does not find pictures, clips or music for you, and does not post to YouTube or
  Instagram. You give it your own media and upload the result yourself.
- One voice and one caption style per reel. English and Hindi only.
- Offline voices on Windows and Linux.

## Run it without Claude

```bash
node reel-maker/selftest/media.mjs
```

```bash
node reel-maker/scripts/make.mjs reel-maker/selftest/reel.json --plan
```

```bash
node reel-maker/scripts/make.mjs reel-maker/selftest/reel.json --out reel.mp4
```

The reel file's fields are in [reel-maker/references/reel-file.md](reel-maker/references/reel-file.md).

## Credit

The idea draws on two projects, with no code taken from either:
[real-maker](https://github.com/sijo-lst/real-maker) (word-timed captions, a blurred
fill for wide footage, post text beside the video) and
[AI-Reel-Generator](https://github.com/nivanguneaishwarya/AI-Reel-Generator) (pictures
plus text become a narrated reel). The engine is shared with
[Product Studio](https://github.com/suryansh-raven-dev/product-studio).

MIT licence.
