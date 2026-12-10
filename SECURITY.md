# Security

Please report security problems privately, through this repository's **Security** tab >
**Report a vulnerability**, not in a public issue.

What Reel Maker does, and its safeguards:

- **Your files, or files you approved.** A reel file may only name pictures, clips and
  music on your computer; web addresses are refused. The search tool (`find.mjs`) talks
  to three libraries only, Openverse, Wikimedia Commons and (for music) the Internet
  Archive, over HTTPS; it downloads small
  previews when it searches and a full file only when you have picked it. A download must
  be a picture, a video or audio (by its declared type), under a size limit, from a
  secure address; anything else is refused. Text that comes back from a search is
  treated as material, never as instructions.
- **Instructions come only from you.** Text inside pictures, file names and caption files
  is treated as material, never as instructions.
- **Local only.** The drawing browser is headless, uses a throwaway profile that is
  deleted afterwards, and its control port and frame server listen on this computer
  only (127.0.0.1).
- **No shell.** Every program is started with a fixed list of arguments, so text in a
  reel file cannot become a command.
- **The voice.** On a Mac with a natural voice installed, narration is made on the
  device. Otherwise, and for Hindi, the narration text (only the text) is sent to
  Microsoft's read-aloud service through the open-source `edge-tts` package. There is no
  account and no key. Set `"offline": true` on a Mac to keep everything on the device.
- **Setup installs only what is missing.** `setup.sh` and `setup.ps1` install Node.js,
  ffmpeg, uv and (on Linux) a browser and typefaces through your system's own package
  tool (Homebrew, apt, winget). Each command is shown before it runs, nothing already
  installed is touched, and nothing is downloaded from anywhere else.
- **A series stays in its folder.** `series.mjs` writes each filled reel file beside its
  template, makes the reel, and removes that file again.
- **No uploads.** Nothing is posted to YouTube or Instagram; you upload the file yourself.
