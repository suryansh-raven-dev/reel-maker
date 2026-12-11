"""Listens to a recording and writes down every word with the moment it is said.
This is what lets a clip of someone talking get word-by-word captions, have its
silences cut, and be searched for its best moments.

It uses the open-source faster-whisper package (Whisper models, run on this
computer's processor). Nothing is sent anywhere: the model is downloaded once
from Hugging Face (no account) and the sound stays on this machine. Run by
make.mjs and clips.mjs:
    uv run --with faster-whisper==1.2.1 hear.py <media> <out.json> [--model small] [--language hi]
    python hear.py <media> <out.json>          (after: pip install faster-whisper==1.2.1)

Writes { language, seconds, model, words: [{ text, start, end }], sentences: [{ start, end, text }] }.
"""
import json
import subprocess
import sys


def sound_of(media):
    """The recording as the model wants it (one channel, 16,000 samples a second), read by
    ffmpeg, which the skill already needs. The package's own reader breaks on newer PyAV."""
    import numpy as np

    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", media, "-vn", "-ac", "1", "-ar", "16000", "-f", "f32le", "-"], capture_output=True)
    if raw.returncode != 0 or not raw.stdout:
        raise SystemExit(f"ffmpeg could not read sound from {media}: {raw.stderr.decode(errors='replace').strip() or 'no sound in it'}")
    return np.frombuffer(raw.stdout, dtype=np.float32)


def main():
    args = sys.argv[1:]
    if len(args) < 2:
        print(__doc__)
        return 2
    media, out = args[0], args[1]
    opt = dict(zip(args[2::2], args[3::2]))
    model_name = opt.get("--model", "small")
    language = opt.get("--language") or None
    try:
        from faster_whisper import WhisperModel
    except ImportError:
        print("faster-whisper is not installed. Install uv (docs.astral.sh/uv), or: pip install faster-whisper==1.2.1", file=sys.stderr)
        return 3

    model = WhisperModel(model_name, device="cpu", compute_type="int8")
    # vad_filter skips stretches with no speech, which stops the model inventing words in silence.
    segments, info = model.transcribe(sound_of(media), language=language, word_timestamps=True, vad_filter=True, vad_parameters={"min_silence_duration_ms": 400})
    words, sentences = [], []
    for seg in segments:
        text = seg.text.strip()
        if not text:
            continue
        sentences.append({"start": round(seg.start, 2), "end": round(seg.end, 2), "text": text})
        for w in seg.words or []:
            t = w.word.strip()
            if t:
                words.append({"text": t, "start": round(w.start, 3), "end": round(w.end, 3)})
        print(f"  {seg.start:7.1f}s  {text}", flush=True)
    with open(out, "w", encoding="utf-8") as f:
        json.dump({"language": info.language, "seconds": round(info.duration, 2), "model": model_name, "words": words, "sentences": sentences}, f, ensure_ascii=False)
    print(f"heard {len(words)} words in {info.duration:.0f}s ({info.language})")
    return 0


if __name__ == "__main__":
    sys.exit(main())
