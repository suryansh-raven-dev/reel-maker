"""Speaks each scene's "say" line with a Microsoft neural voice (the voices
Edge's Read Aloud uses) and writes one audio file per scene plus narration.json,
in the same shape narrate.swift writes. Free, with no account or key.

It goes through the open-source edge-tts package: an unofficial route to
Microsoft's service, so it needs internet and sends the narration text (only
the text) to Microsoft. Run by make.mjs:
    uv run --with edge-tts==7.4.2 narrate_edge.py <voiced.json> <workdir>
    python narrate_edge.py <voiced.json> <workdir>    (after: pip install edge-tts==7.4.2)
    python narrate_edge.py --voices                   list the English, Hindi, Telugu, Tamil and Malayalam voices
"""
import asyncio
import json
import re
import subprocess
import sys
from pathlib import Path

try:
    import edge_tts
except ImportError:
    sys.exit("The edge-tts package is missing. Install uv (https://docs.astral.sh/uv/) or run: pip install edge-tts==7.4.2")

# The default is a deep, calm male voice in each language: the lowest-pitched free one, measured.
DEFAULT_VOICE = {"en": "en-US-ChristopherNeural", "hi": "hi-IN-MadhurNeural", "te": "te-IN-MohanNeural", "ta": "ta-IN-ValluvarNeural", "ml": "ml-IN-MidhunNeural"}


def fail(message, code=1):
    print(message, file=sys.stderr)
    sys.exit(code)


def spoken(say, respell):
    """The text sent to the voice: the caption text with any respellings, word for word."""
    out = []
    for token in say.split():
        core = token.strip(".,;:!?\"'()")
        out.append(token.replace(core, respell[core]) if core in respell else token)
    return out


def align(tokens, marks):
    """Give every caption word the moment the voice starts it. The service marks
    words without their punctuation and may split one token ("sign-in") into
    several marks, so marks are matched to tokens by position in the text."""
    text = " ".join(tokens).lower()
    starts, pos = [], 0
    for t in tokens:
        starts.append(pos)
        pos += len(t) + 1
    times = [None] * len(tokens)
    cursor = 0
    for mark in marks:
        at = text.find(mark["text"].lower(), cursor)
        if at < 0:
            continue
        index = max(i for i, s in enumerate(starts) if s <= at)
        if times[index] is None:
            times[index] = mark["ms"]
        cursor = at + len(mark["text"])
    for i, t in enumerate(times):  # an unmarked token starts with its neighbour
        if t is None:
            times[i] = times[i - 1] if i else 0
    return times


async def render(text, voice, rate, pitch, path):
    percent = round((rate - 1) * 100)
    options = {"rate": f"{percent:+d}%"}
    if pitch:
        options["pitch"] = f"{round(pitch):+d}Hz"
    try:
        talk = edge_tts.Communicate(text, voice, boundary="WordBoundary", **options)
    except TypeError:  # older releases report word marks by default
        talk = edge_tts.Communicate(text, voice, **options)
    marks = []
    with open(path, "wb") as audio:
        async for chunk in talk.stream():
            if chunk["type"] == "audio":
                audio.write(chunk["data"])
            elif chunk["type"] == "WordBoundary":
                marks.append({"text": chunk["text"], "ms": chunk["offset"] // 10000})
    return marks


def length_ms(path):
    out = subprocess.run(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(path)],
        capture_output=True, text=True,
    ).stdout.strip()
    return int(float(out) * 1000) if out else 0


async def main():
    if "--voices" in sys.argv:
        for v in await edge_tts.list_voices():
            if v["Locale"].startswith(("en-", "hi-", "te-", "ta-", "ml-")):
                print(f'  {v["ShortName"]}  ({v["Gender"]}, {v["Locale"]})')
        return
    if len(sys.argv) < 3:
        fail("usage: narrate_edge.py <voiced.json> <workdir>", 2)
    spec = json.loads(Path(sys.argv[1]).read_text(encoding="utf-8"))
    work = Path(sys.argv[2])
    (work / "audio").mkdir(parents=True, exist_ok=True)
    voice = spec.get("voice") or DEFAULT_VOICE.get(spec.get("language") or "en", DEFAULT_VOICE["en"])
    if not re.fullmatch(r"[a-z]{2,3}-[A-Za-z]+-\w+Neural", voice):
        fail(f'"{voice}" is not a Microsoft neural voice. List them with: narrate_edge.py --voices', 3)
    respell = spec.get("respell") or {}
    if spec.get("pronounce") and not respell:
        print('note: "pronounce" (IPA) only works with the Mac voices; use "respell" for this voice.', file=sys.stderr)

    rows = []
    for scene in spec["scenes"]:
        name = f'{scene["id"]}.mp3'
        path = work / "audio" / name
        tokens = scene["say"].split()
        try:
            marks = await render(" ".join(spoken(scene["say"], respell)), voice, float(spec.get("rate") or 1), float(spec.get("pitch") or 0), path)
        except Exception as error:  # offline, or the service changed
            fail(f'Scene "{scene["id"]}": the voice service did not answer ({error}). Check the connection; if it persists, update edge-tts.')
        ms = length_ms(path)
        if ms < 200:
            fail(f'Scene "{scene["id"]}": the voice produced no audio.')
        if not marks:
            fail(f'Scene "{scene["id"]}": the voice reported no word timings, so captions cannot be synced.')
        times = align(spoken(scene["say"], respell), marks)
        rows.append({"id": scene["id"], "file": f"audio/{name}", "ms": ms,
                     "words": [{"text": t, "ms": m} for t, m in zip(tokens, times)]})
        print(f'{scene["id"]}: {ms / 1000:.1f}s')
    (work / "narration.json").write_text(json.dumps(
        {"voice": voice, "voiceName": voice.split("-")[-1].replace("Neural", ""), "language": "-".join(voice.split("-")[:2]), "scenes": rows},
        indent=2), encoding="utf-8")
    print(f"voice: {voice}")


asyncio.run(main())
