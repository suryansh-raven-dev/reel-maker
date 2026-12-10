# The reel file

One JSON file describes a reel. Paths are relative to the file.

```json
{
  "title": "Three Habits",
  "language": "en",
  "size": "hd",
  "fps": 30,
  "range": "sdr",
  "captions": { "style": "karaoke", "position": "bottom", "uppercase": false },
  "theme": { "background": ["#141a2e", "#3b1d5c"], "text": "#ffffff", "accent": "#ffd60a" },
  "music": { "file": "music.m4a", "volume": 0.2 },
  "progress": true,
  "scenes": [
    { "id": "hook", "text": "3 habits that change your mornings",
      "say": "Three small habits can change your whole morning.",
      "media": "photos/sunrise.jpg", "motion": "zoom-in" },
    { "id": "water", "text": "1. Water first",
      "say": "First, drink a glass of water before anything else.",
      "media": "clips/glass.mp4", "transition": "slide-left" }
  ],
  "post": { "title": "3 habits", "caption": "Small changes.", "hashtags": ["habits"] }
}
```

## Whole reel

| Field | Meaning |
|---|---|
| `language` | `en` (default), `hi` Hindi, `hinglish`, `te` Telugu, `ta` Tamil, `ml` Malayalam, `sa` Sanskrit (read by the Hindi voice: ask for a recording instead). Each is spoken from its own script; Hinglish from Roman letters, by the Hindi voice. |
| `shape` | `9:16` vertical (default), `16:9` wide, `1:1` square, `4:5` portrait, `5:4` landscape |
| `size` | the short side: `hd` 1080 (default) or `2k` 1440. So 9:16 is 1080 x 1920 or 1440 x 2560; 16:9 is 1920 x 1080 or 2560 x 1440; 1:1 is 1080 or 1440 square; 4:5 is 1080 x 1350 or 1440 x 1800; 5:4 is 1350 x 1080 or 1800 x 1440 |
| `fps` | `24`, `30` (default) or `60` |
| `range` | `sdr` (default, H.264) or `hdr` (HLG, BT.2020, 10-bit HEVC) |
| `voice` | optional: a neural voice (`hi-IN-MadhurNeural`, `en-IN-NeerjaNeural`) or a Mac voice name; list them with `make.mjs --voices` |
| `rate` | voice speed, `1` is the voice's own speed; default `0.9`, a slow narration pace |
| `pitch` | how much lower or higher the voice sits, in Hz, `-30` to `30`; default `-6` for the default voice, `0` for a named one |
| `offline` | `true` keeps the voice on a Mac, nothing sent anywhere |
| `respell` | `{ "word": "spoken form" }` for a word the neural voice says wrongly; captions keep the plain spelling |
| `captions.style` | `karaoke` (default), `pop`, `box`, `bar`, `outline`, `typewriter`, `marker`, `minimal`, `none` |
| `captions.position` | `bottom` (default), `middle`, `top`; must differ from a scene's `textPosition` |
| `captions.uppercase` | capitals, Latin script only |
| `theme` | `background` (one colour or two for a gradient), `text`, `accent`, `font`; hex colours |
| `art` | for pictures made from prompts: `style` (one line every picture shares), `subjects` (a name and fixed description for each returning person or thing), `avoid`. `make.mjs --prompts` writes the prompts sheet |
| `brand` | a brand file to use (`"brand": "../brand.json"`), or `false` for none. `brand.json` beside the reel file is used by itself |
| `logo`, `handle` | the channel's logo (a picture, best with a clear background) and its name as shown (`"@yourchannel"`). Usually in the brand file |
| `watermark` | where the logo and handle sit on every frame: `{ "position": "top-left" (or `top-right`, `bottom-left`, `bottom-right`), "opacity": 0.9 }`, or `false` |
| `endCard` | a closing scene added by itself: `{ "text": "Follow for more", "seconds": 3 }`, or `false` |
| `cover` | a designed cover: `{ "text": "3 habits for\ncalmer mornings", "scene": a scene's id, "at": seconds into it, "textPosition" }` |
| `shapes` | several shapes in one go: `["9:16", "1:1"]`, one file per shape |
| `speakers` | named voices: `{ "guide": "en-US-GuyNeural", "friend": { "voice": "en-US-AriaNeural", "rate": 1.05 } }` |
| `hold` | quiet seconds after every spoken line, 0 to 8 (default 0; 0.5 in the cinematic look) |
| `sounds` | a list of sounds at their moments: `{ "sound": "bell" or "drone", or "file": "sounds/flute.mp3", "at": a scene id or seconds, "offset", "volume" (0.6), "seconds" }` |
| `look` | `plain` (default) or `cinematic`: glow, darkened edges, grain, a warm grade, floating dust, serif type, dissolves |
| `effects` | tunes the look, or adds parts of it to a plain reel: `glow`, `vignette`, `grain` (0 to 1), `grade` (`none`, `warm`, `gold`, `cool`), `particles` (`none`, `dust`, `petals`) |
| `type` | `sans` (default) or `serif` (the cinematic look's default): Judson for Latin, Tiro Devanagari Sanskrit for Devanagari |
| `music` | `file` (the user's own audio) and `volume` 0 to 1 (default 0.22); it dips under the voice and fades out. `"beat": true` holds each scene a moment so the next arrives on the music's beat |
| `progress` | `true` draws a thin progress line at the bottom |
| `post` | `title`, `caption`, `hashtags`: written to `<name>-post.txt` |

## Each scene

| Field | Meaning |
|---|---|
| `id` | small letters, digits, dashes; unique |
| `say` | what the voice says. A scene lasts as long as its voice. |
| `voice` | the person's own recording for this scene, instead of the made voice; `say` then only feeds the captions, in any script |
| `lineStarts` | with `voice`: the seconds into the recording at which each line of `say` (split by `\n`) starts |
| `hold` | quiet seconds after this scene's voice, 0 to 8 |
| `text` | words on screen, under 70 characters a line; `\n` starts a new line (4 at most) |
| `seconds` | length of a scene with no `say` (default 2.6) |
| `media` | a picture (jpg, png, webp, heic...) or a video (mp4, mov, webm...). Left out: words on a moving coloured background. |
| `art` | what this scene's picture shows, for the prompts sheet: subject and composition only, `{name}` for a subject. Needs `media` (the name the picture will be saved under; it may not exist yet) |
| `mediaStart`, `mediaEnd` | seconds into a video to start from, and to cut it at |
| `speed` | a video's speed, from 0.25 (slow motion) to 4; 1 is as filmed |
| `clipSound` | `true` keeps a video's own sound, a number above 0 and at most 1 sets its volume |
| `speaker` | which of `speakers` says this scene |
| `fit` | `cover` (fills the frame, default) or `contain` (whole picture over a blurred copy; use for wide pictures) |
| `motion` | `zoom-in`, `zoom-out`, `pan-left`, `pan-right`, `pan-up`, `pan-down`, `drift`, `none`; varies by itself when left out |
| `transition` | how this scene arrives: `cut`, `fade` (default), `slide-left`, `slide-right`, `slide-up`, `slide-down`, `zoom`, `blur`, `wipe`, `iris`, `flash`, `dissolve` (the cinematic look's default) |
| `camera` | a move across the picture, instead of `motion`: `{ "from": { "x": 0.35, "y": 0.5, "zoom": 2.6 }, "to": "whole" }`. `x`, `y`: shares of the picture; `zoom`: 1 to 4. Names: `whole`, `center`, `top`, `bottom`, `left`, `right` |
| `transitionSeconds` | how long this scene's transition lasts, 0.2 to 3 (never more than 6 tenths of either scene) |
| `textAnimation` | `rise` (default; `fade` in the cinematic look), `pop`, `type`, `fade`, `none` |
| `textPosition` | `top` (default), `middle`, `bottom` |

## Writing well

- Hook first: the opening scene says why to keep watching, in under 3 seconds.
- 3 to 5 seconds a scene. A still held over 6.5 seconds is flagged.
- Say numbers as words the voice can read ("three", "तीन").
- Hindi: full Devanagari, with the danda (।) to end sentences. English words inside Hindi
  speech are better written in Devanagari ("रील", "वीडियो").
- Hinglish: Roman letters, the way people type it ("Kal se start karo"). The Hindi voice
  reads it. If it says a word wrong, add that word to `respell` with its Devanagari
  spelling (`"respell": { "aadat": "आदत" }`): the caption keeps the Roman word.
- Telugu, Tamil, Malayalam: the language's own letters throughout. Default voices are
  Mohan (Telugu), Valluvar (Tamil) and Midhun (Malayalam), male like every default;
  `make.mjs --voices` lists the female ones.

## Stress and series

- `*word*` or `*several words*` in `say`, `text` or `cover.text` shows those words in the
  accent colour. The stars are removed before anything is spoken or drawn.
- A brand file (`brand.json`) may hold: `theme`, `captions`, `look`, `effects`, `type`,
  `voice`, `rate`, `pitch`, `language`, `music`, `hold`, `speakers`, `logo`, `handle`, `watermark`,
  `endCard`, `size`, `shape`, `shapes`, `fps`, `progress`, `pronounce`, `respell`,
  `offline`. File names inside it are beside the brand file.
- A series file: `{ "template": "tip.json", "out": "series", "values": { defaults },
  "items": [ { "name": "tip-01", "values": { ... }, "set": { whole fields } } ] }`.
  `{{key}}` in the template takes the item's value; `{{name}}` is the item's name.
