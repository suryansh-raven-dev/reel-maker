# Security

Please report security problems privately, through this repository's **Security** tab >
**Report a vulnerability**, not in a public issue.

What Reel Maker does, and its safeguards:

- **Your files only.** A reel file may name pictures, clips and music on your computer.
  Web addresses are refused; the skill tells the agent never to download media for you.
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
- **No uploads.** Nothing is posted to YouTube or Instagram; you upload the file yourself.
