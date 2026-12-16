# Changes

## 1.11.1

- **The flat look's shapes frame the reel instead of covering it.** They are smaller and
  softer, sit on the frame's edges partly outside it, and keep to the corners in a wide
  frame, so they no longer run behind the title, the captions or a chart, diagram or code
  card.

## 1.11.0

More to work with.

- **More free footage** (`find.mjs`): NASA's image and video library and the Internet
  Archive's public-domain and Creative Commons films are searched alongside Openverse and
  Wikimedia Commons. Each result carries what its source asks (NASA: no logo, no
  endorsement; a long film: cut the moment you want), and the credits keep it.
- **Named looks**: `clean`, `flat`, `bold`, `documentary` and `vintage` join `plain` and
  `cinematic`. Each sets colours, caption style, type, transitions, word animation and
  effects together; the reel's own settings still win. `--look` tries one without
  editing the file. `effects.backdrop` (`lights`, `grid`, `shapes`) sets what moves
  behind words with no picture.
- **Chart, diagram and code scenes** (`chart`, `diagram`, `code`): bars that rise one
  after another or a line that draws itself, with a highlighted value; boxes that appear
  in order joined by arrows, with an optional loop; a code card whose lines appear one by
  one, coloured by kind, with lines highlighted. Each fits between the words and the
  captions in every shape, and the check proves it drew.
- **Clean-up** (`denoise`, new sounds, `transitionSounds`): background noise is taken
  out of a recording or a clip's sound, set to the noise level measured in it, and the
  check reports the level before and after. Eight short effects are built in (whoosh,
  pop, click, ding, rise, boom, tick, typing), and a whoosh can go on every transition
  that moves the picture.

## 1.10.0

Someone talking.

- **Captions from a clip's own speech** (`speech`): a video of someone talking is
  listened to on the computer (faster-whisper, free, nothing sent out) and captioned word
  by word in the reel's caption style. The scene lasts as long as the stretch used and
  keeps its sound; graphics can arrive on a word the person says.
- **Tidy** (`tidy`): silences over 0.6 seconds and "um"s and "uh"s are cut out and the
  rest joined, with the captions kept in step. The check reports how much was cut.
- **Keep the face in frame** (`focus: "face"`): the speaker's face is found (OpenCV) and
  the picture aimed at it, following it when it moves, so a wide clip works in a tall reel.
- **A long recording into Shorts** (`clips.mjs`): the recording is written out as
  numbered sentences with suggested moments; the agent picks, and each pick becomes its
  own reel, cut on sentence edges, tidied and checked. A sound-only recording becomes
  clips over a coloured background.
- Setup lists listening and face finding as optional parts.

## 1.9.0

Motion graphics.

- **Callouts** (`callouts`): a circle, an arrow or a box drawn onto the picture at a
  point, with a short label. It moves with the picture's motion and camera.
- **A lower third** (`lowerThird`): a name strap that wipes in, with a line under the name.
- **Step numbers** (`step`): the number in a disc over the words, and short bars showing
  how far along the steps are.
- **Counting numbers** (`stat`): a figure that counts up, what it measures, and a bar that
  fills when it is a share of something.
- **Quote cards** (`quote`): the words line by line, and who said it.
- **A call to action** (`cta`, and `cta` in `endCard`): a follow, subscribe, like, share,
  save or comment button that lands, is tapped and answers the tap.
- **Icon and emoji pops** (`icons`): sixteen built-in icons, or an emoji.
- **Split scenes** (`split`): a second picture or clip stacked, side by side, or small in
  a corner, with a name for each.
- **A logo opener** (`opener`): the logo lands with a ring round it and the name is typed.
- **On a word**: callouts, icons, the lower third and the button can arrive as a word of
  the voice is spoken (`"on": "summit"`).
- **Clear of the apps' buttons**: on a vertical reel the check holds every caption, word
  and graphic against the top 7%, bottom 17% and right 11% of the lower half of the
  frame, and fails when one sits there. To pass it by default, captions and words in the
  lower half of a tall frame are now a little narrower (78% of the width, from 86% and
  84%), and a watermark in a bottom corner sits a little higher and further in.
- The check proves each graphic is on the picture: a frame is drawn with it and without
  it, and the two must differ.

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
