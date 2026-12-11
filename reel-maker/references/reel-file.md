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
| `endCard` | a closing scene added by itself: `{ "text": "Follow for more", "seconds": 3 }`, or `false`. `"cta": "follow"` adds a button under it (see "Motion graphics") |
| `opener` | `true`, or `{ "seconds": 1.6, "text": "Quiet Mornings" }`: the logo lands with a ring round it and the name is typed under it, before the first scene. Needs a `logo`, a `handle` or its own `text`. Usually in the brand file |
| `safeZones` | `false` stops the check that nothing sits under the apps' own buttons on a vertical reel. Left out, it is checked |
| `cover` | a designed cover: `{ "text": "3 habits for\ncalmer mornings", "scene": a scene's id, "at": seconds into it, "textPosition" }` |
| `shapes` | several shapes in one go: `["9:16", "1:1"]`, one file per shape |
| `speakers` | named voices: `{ "guide": "en-US-GuyNeural", "friend": { "voice": "en-US-AriaNeural", "rate": 1.05 } }` |
| `hold` | quiet seconds after every spoken line, 0 to 8 (default 0; 0.5 in the cinematic look) |
| `sounds` | a list of sounds at their moments: `{ "sound": "bell", or "file": "sounds/flute.mp3", "at": a scene id or seconds, "offset", "volume" (0.6), "seconds" }`. Built in (made on the computer, nothing to credit): `bell`, `drone` (long, ambient), `whoosh`, `pop`, `click`, `ding`, `rise` (builds to a moment), `boom`, `tick` (a clock), `typing` |
| `transitionSounds` | `true` puts a soft whoosh on every transition that moves the picture (slides, zoom, wipe, iris, flash); a number from above 0 to 1 sets its volume (default 0.35) |
| `denoise` | `true` takes background noise (hiss, hum, a fan, traffic) out of every recording (`voice`) and kept clip sound (`clipSound`, `speech`); a number from 0.1 to 1 sets the strength (true is 0.6). A scene's own `denoise` wins. The check reports the noise level before and after |
| `look` | a named look that sets colours, caption style, type, transitions and effects together. `plain` (default); `cinematic` (glow, darkened edges, grain, warm grade, floating dust, serif, dissolves); `clean` (calm and professional: navy, a soft grid behind words, a caption bar, gentle fades); `flat` (flat motion graphics: solid colour, drifting shapes, boxed captions, slides and pops); `bold` (loud: black to purple, pink accent, darkened edges, pop captions, zooms); `documentary` (grey, cool grade, light grain, serif, plain captions, dissolves); `vintage` (warm and old: gold grade, heavy grain, dust, typewriter captions and words). The reel file's own `theme`, `captions`, `type` and `effects` win over the look's. `--look name` tries another look without editing the file |
| `effects` | tunes the look, or adds parts of it to a plain reel: `glow`, `vignette`, `grain` (0 to 1), `grade` (`none`, `warm`, `gold`, `cool`), `particles` (`none`, `dust`, `petals`), `backdrop` (behind words with no picture: `lights`, `grid`, `shapes`) |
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
| `denoise` | this scene's recording or clip sound only: `true`, `false`, or a strength from 0.1 to 1 (see the whole-reel `denoise`) |
| `speech` | `true` on a video of someone talking: the clip is listened to and captioned with what is said, word by word. The scene lasts as long as the stretch used and keeps its sound. Also `{ "language": "hi", "model": "small" }` (language left out: worked out by listening; model: `tiny`, `base`, `small`, `medium`, `large-v3`). Not with `say`, `voice`, `speaker`, `seconds` or `speed`. An `on` word must be one heard in the clip |
| `tidy` | with `speech`: cuts silences longer than 0.6 seconds and the "um"s and "uh"s, then joins what is left. `{ "gap": 1.0, "fillers": false }` keeps longer pauses or the fillers |
| `focus` | `"face"` on a video: finds the speaker's face and keeps it in the frame, following it when it moves. A wide clip in a tall reel then shows the person, not the middle. Not with `camera` or `split` |
| `speaker` | which of `speakers` says this scene |
| `fit` | `cover` (fills the frame, default) or `contain` (whole picture over a blurred copy; use for wide pictures) |
| `motion` | `zoom-in`, `zoom-out`, `pan-left`, `pan-right`, `pan-up`, `pan-down`, `drift`, `none`; varies by itself when left out |
| `transition` | how this scene arrives: `cut`, `fade` (default), `slide-left`, `slide-right`, `slide-up`, `slide-down`, `zoom`, `blur`, `wipe`, `iris`, `flash`, `dissolve` (the cinematic look's default) |
| `camera` | a move across the picture, instead of `motion`: `{ "from": { "x": 0.35, "y": 0.5, "zoom": 2.6 }, "to": "whole" }`. `x`, `y`: shares of the picture; `zoom`: 1 to 4. Names: `whole`, `center`, `top`, `bottom`, `left`, `right` |
| `transitionSeconds` | how long this scene's transition lasts, 0.2 to 3 (never more than 6 tenths of either scene) |
| `textAnimation` | `rise` (default; `fade` in the cinematic look), `pop`, `type`, `fade`, `none` |
| `textPosition` | `top` (default), `middle`, `bottom` |
| `step` | `2`, or `{ "n": 2, "of": 5 }`: the step's number in a disc over the words; with `of`, short bars under the words show how far along |
| `stat` | a number that counts up, in the middle of the frame: `{ "value": 72, "suffix": "%", "label": "skip breakfast", "of": 100 }`. Also `from` (0), `prefix`, `decimals` (0 to 3). With `of`, a bar fills to that share |
| `quote` | a quote card, in the middle: `{ "text": "The morning sets the day.", "by": "An old saying" }` |
| `chart` | an animated chart, in the middle. Bars rise one after another: `{ "type": "bar", "values": [{ "label": "Mon", "value": 3 }, { "label": "Tue", "value": 5 }], "suffix": "%", "highlight": "Tue", "title": "Hours walked" }`. `"type": "line"` draws a line from left to right. 2 to 8 bars or 2 to 12 points, labels 14 characters at most, values 0 and above. Also `prefix`, `decimals` (0 to 2). `highlight` puts one value in the accent and mutes the rest |
| `diagram` | boxes that appear in order, joined by arrows: `{ "steps": ["Idea", "Script", "Voice", "Reel"], "title": "How it works" }`. 2 to 5 steps of 28 characters at most; the last is filled. `layout`: `row` or `column` (left out: a row in a wide frame, a column in a tall one). `"loop": true` adds an arrow from the last back to the first |
| `code` | a code card whose lines appear one by one, coloured by kind (keywords, strings, numbers, comments): `{ "text": "plan = ['walk']\nprint(plan)", "language": "Python", "highlight": [2] }`. 1 to 14 lines of 48 characters at most; `highlight` marks lines by number once all are in |
| `lowerThird` | a name strap: `{ "title": "Asha Rao", "subtitle": "Mountain guide" }` |
| `callouts` | 1 to 4 marks drawn on the picture: `{ "shape": "circle", "x": 0.6, "y": 0.4, "label": "The summit" }`. `shape`: `circle`, `arrow`, `box`. `x`, `y`: shares of the picture, as for `camera`. Also `size` (a share of the picture's width; left out, about a quarter of the frame), `w` and `h` for a box, `from` for an arrow (`left`, `right`, `top`, `bottom`) |
| `icons` | 1 to 5 that pop in: `{ "icon": "heart", "on": "love" }` or `{ "emoji": "🔥" }`. Icons: `heart`, `star`, `check`, `cross`, `fire`, `bulb`, `bolt`, `clock`, `pin`, `bell`, `thumb`, `sparkle`, `up`, `down`, `question`, `exclaim`. Also `x`, `y` (shares of the frame; left out, it finds a free spot), `size`, `color` (`accent` or a hex colour) |
| `cta` | a button that lands, is tapped and answers the tap: `"follow"`, `"subscribe"`, `"like"`, `"share"`, `"save"`, `"comment"`, or `{ "kind": "follow", "text": "Follow karo" }` |
| `split` | a second picture or clip in the same scene: `{ "media": "after.jpg", "labels": ["Before", "After"] }`. `layout`: `stack` (one over the other; the default in a tall or square frame), `side` (the default in a wide one), `pip` (a small picture in a `corner`). Also `mediaStart` |

## Motion graphics

- **When each arrives.** `callouts`, `icons`, `lowerThird` and `cta` take `"at": 1.2`
  (seconds into the scene) or `"on": "summit"` (as that word of `say` is spoken), and
  `"seconds"` for how long they stay. Left out, they arrive early in the scene and stay
  to its end.
- **Where each sits.** A `stat`, `quote`, `chart`, `diagram` or `code` card takes the
  middle of the frame, one per scene, so that scene's words and the captions go
  elsewhere; the card fits itself into the space they leave. A card scene lasts long
  enough for the card to build (a chart about 3 to 5 seconds, a diagram about a second
  a step). A `lowerThird` and a `cta` share one
  place, under the middle and above the captions: one of them per scene. A `step` sits
  over the scene's `text`.
- **A callout's `x` and `y` are on the picture**, not the frame, so the mark moves with
  the picture's motion and camera. On a video it stays where it is put.
- **A split** fills each half with its picture. `"layout": "pip"` keeps the main picture
  whole, and may have callouts and a camera move.
- **A button's word** is English unless `text` says otherwise. An emoji needs an emoji
  typeface on the computer; the built-in icons need nothing.
- **Under the apps' buttons.** On a vertical reel the check holds every caption, word,
  strap, button and icon against the top 7%, the bottom 17% and the right 11% of the
  lower half of the frame, and fails when one sits there. These are the margins most
  published measurements agree on; the apps publish none for ordinary posts.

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
  `endCard`, `opener`, `size`, `shape`, `shapes`, `fps`, `progress`, `pronounce`, `respell`,
  `offline`, `safeZones`. File names inside it are beside the brand file.
- A series file: `{ "template": "tip.json", "out": "series", "values": { defaults },
  "items": [ { "name": "tip-01", "values": { ... }, "set": { whole fields } } ] }`.
  `{{key}}` in the template takes the item's value; `{{name}}` is the item's name.
