#!/usr/bin/env python3
"""Edits videos inside a chat app's own sandbox (ChatGPT, Claude, Gemini): one file,
Python + Pillow + an ffmpeg program, no internet, no account.

  python chat_video.py --doctor                 what this sandbox can do
  python chat_video.py --probe a.mp4 b.jpg      length, size and sound of each file
  python chat_video.py plan.json [--out x.mp4]  make the video, then check it
      [--files <folder>]  where the dropped files are (default: the plan's folder);
                          a plan may only name files inside it

A plan is JSON. Every field but "scenes" is optional (with no "shape", the video takes
the shape nearest to its first clip or picture, so nothing is cut off by default):
  { "shape": "9:16" | "16:9" | "1:1" | "4:5" | "5:4",   "size": "720" | "hd" | "2k",
    "fps": 24 | 30 | 60,   "accent": "#ffd23f",   "font": "a .ttf the user dropped",
    "music": { "file": "song.mp3", "volume": 0.25 },   "voice": { "file": "voice.m4a" },
    "scenes": [
      { "file": "clip.mp4", "from": 2, "to": 7, "fit": "fill" | "contain", "mute": false,
        "text": "words at the top", "caption": "words at the bottom, shown a few at a time",
        "captions": [ { "from": 0, "to": 1.5, "text": "or timed by hand" } ],
        "zoom": { "x": 0.7, "y": 0.3, "scale": 1.8 },   "transition": "fade" },
      { "file": "photo.jpg", "seconds": 4, "motion": "zoom-in" | "zoom-out" | "pan-left" | "pan-right" },
      { "card": "Big words", "sub": "smaller words", "seconds": 3, "background": "#101418" } ] }
Transitions (into a scene): cut, fade, dissolve, slide-left, slide-right, slide-up, slide-down,
wipe, zoom, blur, iris, flash.
"""
import json, math, os, re, shutil, subprocess, sys, tempfile

SHAPES = {"9:16": (9, 16), "16:9": (16, 9), "1:1": (1, 1), "4:5": (4, 5), "5:4": (5, 4)}
SIZES = {"720": 720, "hd": 1080, "2k": 1440}
XFADE = {"cut": "fade", "fade": "fade", "dissolve": "dissolve", "slide-left": "slideleft", "slide-right": "slideright",
         "slide-up": "slideup", "slide-down": "slidedown", "wipe": "wipeleft", "zoom": "zoomin", "blur": "hblur",
         "iris": "circleopen", "flash": "fadewhite"}
MOTIONS = ["zoom-in", "zoom-out", "pan-left", "pan-right"]
IMAGES = (".jpg", ".jpeg", ".png", ".webp", ".bmp")
DEVANAGARI = re.compile("[\u0900-\u097f]")
JOINED = re.compile("[\u0900-\u0dff]")  # Indian scripts: letters join, which needs Pillow's raqm


def die(msg, code=1):
    print(msg, file=sys.stderr)
    sys.exit(code)


def find_ffmpeg():
    exe = shutil.which("ffmpeg")
    if exe:
        return exe
    try:
        import imageio_ffmpeg
        return imageio_ffmpeg.get_ffmpeg_exe()
    except Exception:
        return None


FFMPEG = find_ffmpeg()


def run(args, quiet=True):
    r = subprocess.run([FFMPEG, "-hide_banner", "-y"] + args, capture_output=True, text=True, errors="replace")
    if r.returncode != 0 and not quiet:
        die("ffmpeg could not do a step:\n" + "\n".join(r.stderr.strip().splitlines()[-6:]))
    return r


def probe(path):
    """Length, picture size and sound of a file, read from ffmpeg's own description of it."""
    err = subprocess.run([FFMPEG, "-hide_banner", "-i", path], capture_output=True, text=True, errors="replace").stderr
    info = {"file": path, "seconds": None, "width": None, "height": None, "sound": bool(re.search(r"Stream #.*Audio:", err))}
    m = re.search(r"Duration: (\d+):(\d+):(\d+\.\d+)", err)
    if m and not path.lower().endswith(IMAGES):
        info["seconds"] = round(int(m[1]) * 3600 + int(m[2]) * 60 + float(m[3]), 2)
    m = re.search(r"Stream #.*Video:.*?[ ,](\d{2,5})x(\d{2,5})", err)
    if m:
        w, h = int(m[1]), int(m[2])
        if re.search(r"rotation of -?(90|270)", err) or re.search(r"rotate\s*:\s*(90|270)", err):
            w, h = h, w
        info["width"], info["height"] = w, h
    return info


# ---- words on the picture (drawn with Pillow, laid over by ffmpeg)

FONT_PLACES = ["/usr/share/fonts", "/usr/local/share/fonts", os.path.expanduser("~/.fonts"), "/System/Library/Fonts",
               "/Library/Fonts", "C:\\Windows\\Fonts", "/mnt/data", "."]
LATIN = ["DejaVuSans-Bold", "LiberationSans-Bold", "NotoSans-Bold", "Arial Bold", "arialbd", "Helvetica", "FreeSansBold", "OpenSans-Bold"]
HINDI = ["NotoSansDevanagari-Bold", "NotoSansDevanagari", "Lohit-Devanagari", "Nirmala", "Mangal", "KohinoorDevanagari", "Kohinoor.", "Devanagari Sangam MN", "DevanagariMT", "ITFDevanagari"]
_fonts = None


def all_fonts():
    global _fonts
    if _fonts is None:
        _fonts = []
        for place in FONT_PLACES:
            if not os.path.isdir(place):
                continue
            for root, _dirs, files in os.walk(place):
                if root.count(os.sep) - place.count(os.sep) > 4:
                    continue
                _fonts += [os.path.join(root, f) for f in files if f.lower().endswith((".ttf", ".otf", ".ttc"))]
    return _fonts


def pick_font(text, chosen=None):
    if chosen and os.path.isfile(chosen):
        return chosen
    wanted = HINDI if DEVANAGARI.search(text or "") else LATIN
    for name in wanted:
        for path in all_fonts():
            if os.path.basename(path).lower().startswith(name.lower()):
                return path
    return None


def load_font(text, px, chosen=None):
    from PIL import ImageFont
    path = pick_font(text, chosen)
    if path:
        try:
            return ImageFont.truetype(path, px)
        except Exception:
            pass
    try:
        return ImageFont.load_default(px)
    except TypeError:
        return ImageFont.load_default()


def wrap(draw, text, font, width):
    rows, row = [], ""
    for word in str(text).split():
        trial = (row + " " + word).strip()
        if row and draw.textlength(trial, font=font) > width:
            rows.append(row)
            row = word
        else:
            row = trial
    return rows + ([row] if row else [])


def text_layer(path, W, H, text, where, accent, chosen=None, sub=None):
    """A see-through picture the size of the frame with words on it."""
    from PIL import Image, ImageDraw
    U = min(W, H)
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    px = int(U * {"top": 0.062, "bottom": 0.066, "card": 0.1}[where])
    font = load_font(text, px, chosen)
    rows = wrap(d, text, font, W * 0.84)
    while len(rows) > 4 and px > U * 0.04:
        px -= 4
        font = load_font(text, px, chosen)
        rows = wrap(d, text, font, W * 0.84)
    line = int(px * 1.28)
    tall = H > W * 1.5
    centre = {"top": H * (0.2 if tall else 0.17), "bottom": H * (0.73 if tall else 0.82), "card": H * 0.46}[where]
    y = centre - line * len(rows) / 2
    for row in rows:
        w = d.textlength(row, font=font)
        d.text(((W - w) / 2, y), row, font=font, fill=(255, 255, 255, 255), stroke_width=max(2, px // 9), stroke_fill=(0, 0, 0, 230))
        y += line
    if where in ("top", "card"):
        d.rounded_rectangle([W / 2 - U * 0.05, y + px * 0.25, W / 2 + U * 0.05, y + px * 0.25 + max(4, U * 0.007)], radius=4, fill=accent)
    if sub:
        sfont = load_font(sub, int(U * 0.045), chosen)
        y += px * 0.9
        for row in wrap(d, sub, sfont, W * 0.8):
            w = d.textlength(row, font=sfont)
            d.text(((W - w) / 2, y), row, font=sfont, fill=(255, 255, 255, 235), stroke_width=2, stroke_fill=(0, 0, 0, 200))
            y += int(U * 0.045 * 1.3)
    img.save(path)


def caption_chunks(text, seconds):
    """A few words at a time, each on screen for a share of the scene that matches its length."""
    words, chunks, row = str(text).split(), [], []
    for w in words:
        if row and (len(row) >= 4 or len(" ".join(row + [w])) > 24):
            chunks.append(" ".join(row))
            row = []
        row.append(w)
    if row:
        chunks.append(" ".join(row))
    total = sum(len(c) + 2 for c in chunks) or 1
    t, out, span = 0.15, [], max(0.5, seconds - 0.3)
    for c in chunks:
        dur = span * (len(c) + 2) / total
        out.append({"from": round(t, 2), "to": round(t + dur, 2), "text": c})
        t += dur
    return out


# ---- the plan

def inside(root, base, name):
    """The real place of a file a plan names, or None when it is not inside the dropped files."""
    if not name or "://" in str(name):
        return None
    real, top = os.path.realpath(os.path.join(base, str(name))), os.path.realpath(root)
    return real if os.path.isfile(real) and os.path.commonpath([real, top]) == top else None


def can_join():
    try:
        from PIL import features
        return bool(features.check("raqm"))
    except Exception:
        return False


def problems(plan, base, root):
    out = []
    words = " ".join(str(s.get(k, "")) for s in (plan.get("scenes") or []) if isinstance(s, dict) for k in ("card", "sub", "text", "caption"))
    words += " ".join(str(c.get("text", "")) for s in (plan.get("scenes") or []) if isinstance(s, dict) for c in (s.get("captions") or []))
    if plan.get("font") and not inside(root, base, plan["font"]):
        out.append("font: the file was not found among the dropped files")
    if JOINED.search(words):
        if not can_join():
            out.append("words in an Indian script cannot be drawn correctly here (this Pillow cannot join the letters); use Roman letters, and tell the user why")
        elif not plan.get("font") and not (DEVANAGARI.search(words) and pick_font("\u0915")):
            out.append('no typeface for these letters here; ask the user to drop a .ttf for the script and name it in "font"')
    if plan.get("shape") is not None and plan["shape"] not in SHAPES:
        out.append('shape: use one of ' + ", ".join(SHAPES))
    if str(plan.get("size", "hd")) not in SIZES:
        out.append('size: use one of ' + ", ".join(SIZES))
    if plan.get("fps", 30) not in (24, 30, 60):
        out.append("fps: use 24, 30 or 60")
    scenes = plan.get("scenes")
    if not isinstance(scenes, list) or not scenes:
        return out + ["scenes: list at least one scene"]
    for key in ("music", "voice"):
        f = (plan.get(key) or {}).get("file")
        if plan.get(key) and not inside(root, base, f):
            out.append(f"{key}: the file was not found among the dropped files")
    for i, s in enumerate(scenes):
        at = f"scene {i + 1}"
        if "card" in s:
            if not str(s["card"]).strip():
                out.append(f"{at}: a card needs words")
        elif "file" in s:
            if "://" in str(s["file"]):
                out.append(f"{at}: web addresses are not allowed; use a dropped file")
            elif not inside(root, base, s["file"]):
                out.append(f'{at}: "{s["file"]}" was not found among the dropped files')
            elif not str(s["file"]).lower().endswith(IMAGES) and ("from" in s or "to" in s):
                try:
                    a, b, length = float(s.get("from", 0)), s.get("to"), probe(inside(root, base, s["file"]))["seconds"]
                    b = None if b is None else float(b)
                    if a < 0 or (b is not None and b <= a):
                        out.append(f'{at}: "to" must be later than "from", and "from" cannot be below 0')
                    elif length and a >= length:
                        out.append(f'{at}: "from" is {a} s but the clip is only {length} s long')
                    elif length and b is not None and b > length + 0.5:
                        out.append(f'{at}: "to" is {b} s but the clip is only {length} s long')
                except (TypeError, ValueError):
                    out.append(f'{at}: "from" and "to" are numbers of seconds')
        else:
            out.append(f'{at}: needs "file" (a video or picture) or "card" (words on a colour)')
        if s.get("transition", "cut") not in XFADE:
            out.append(f"{at}: transition is one of " + ", ".join(XFADE))
        if s.get("motion") and s["motion"] not in MOTIONS:
            out.append(f"{at}: motion is one of " + ", ".join(MOTIONS))
        if s.get("fit", "fill") not in ("fill", "contain"):
            out.append(f'{at}: fit is "fill" or "contain"')
        z = s.get("zoom")
        if z and not (0 <= z.get("x", 0.5) <= 1 and 0 <= z.get("y", 0.5) <= 1 and 1 < z.get("scale", 1.6) <= 4):
            out.append(f"{at}: zoom x and y are 0 to 1, scale is above 1 and at most 4")
    return out


def shape_of(plan, base):
    """The plan's shape; when it names none, the shape nearest to its first clip or picture."""
    if plan.get("shape") in SHAPES:
        return plan["shape"]
    for s in plan.get("scenes") or []:
        if isinstance(s, dict) and s.get("file"):
            info = probe(os.path.abspath(os.path.join(base, str(s["file"]))))
            if info["width"] and info["height"]:
                ratio = info["width"] / info["height"]
                return min(SHAPES, key=lambda k: abs(math.log(ratio * SHAPES[k][1] / SHAPES[k][0])))
    return "9:16"


def frame_of(plan, base="."):
    w, h = SHAPES[shape_of(plan, base)]
    short = SIZES[str(plan.get("size", "hd"))]
    even = lambda n: int(round(n / 2) * 2)
    return (short, even(short * h / w)) if w <= h else (even(short * w / h), short)


def render_scene(i, s, plan, base, work, W, H, F):
    """One scene as its own small video: exactly the frame's size and speed, always with a sound track."""
    out = os.path.join(work, f"scene{i:02d}.mp4")
    accent, chosen = plan.get("accent", "#ffd23f"), plan.get("font") and os.path.join(base, plan["font"])
    inputs, sound = [], None
    if "card" in s:
        dur = float(s.get("seconds", 3))
        bg = s.get("background", "#101418")
        inputs += ["-f", "lavfi", "-t", f"{dur}", "-i", f"color=c={bg.replace('#', '0x')}:s={W}x{H}:r={F}"]
        chain = "[0:v]format=yuv420p[v0]"
    else:
        path = os.path.abspath(os.path.join(base, str(s["file"])))
        info = probe(path)
        if path.lower().endswith(IMAGES) or not info["seconds"]:
            dur = float(s.get("seconds", 4))
            n = max(1, int(round(dur * F)))
            inputs += ["-loop", "1", "-framerate", f"{F}", "-t", f"{dur}", "-i", path]
            motion = s.get("motion", "zoom-in")
            s_fit_contain = s.get("fit", "fill") == "contain"
            z = {"zoom-in": f"1+0.14*on/{n}", "zoom-out": f"1.14-0.14*on/{n}"}.get(motion, "1.14")
            if s_fit_contain:  # nothing may be cut off, so the whole picture stays in the frame
                z = "1"
            x = {"pan-left": f"(iw-iw/zoom)*(1-on/{n})", "pan-right": f"(iw-iw/zoom)*on/{n}"}.get(motion, "(iw-iw/zoom)/2")
            big = f"scale={W * 2}:{H * 2}:force_original_aspect_ratio"
            if s.get("fit", "fill") == "contain":  # the whole picture, on a blurred copy of itself
                fitted = (f"[0:v]split[x][y];[x]{big}=increase,crop={W * 2}:{H * 2},boxblur=40:4,eq=brightness=-0.12[bg];"
                          f"[y]{big}=decrease[fg];[bg][fg]overlay=(W-w)/2:(H-h)/2,")
            else:
                fitted = f"[0:v]{big}=increase,crop={W * 2}:{H * 2},"
            chain = (f"{fitted}"
                     f"zoompan=z='{z}':x='{x}':y='(ih-ih/zoom)/2':d=1:s={W}x{H}:fps={F},format=yuv420p[v0]")
        else:
            start = max(0.0, float(s.get("from", 0)))
            end = min(float(s.get("to", info["seconds"])), info["seconds"])
            dur = max(0.3, end - start)
            inputs += ["-ss", f"{start}", "-t", f"{dur}", "-i", path]
            if info["sound"] and not s.get("mute"):
                sound = f"[0:a]volume={float(s.get('volume', 1))},aresample=48000,aformat=channel_layouts=stereo,apad[a]"
            if s.get("fit", "fill") == "contain":
                chain = (f"[0:v]fps={F},split[x][y];[x]scale={W}:{H}:force_original_aspect_ratio=increase,crop={W}:{H},boxblur=28:4,eq=brightness=-0.12[bg];"
                         f"[y]scale={W}:{H}:force_original_aspect_ratio=decrease[fg];[bg][fg]overlay=(W-w)/2:(H-h)/2")
            else:
                chain = f"[0:v]fps={F},scale={W}:{H}:force_original_aspect_ratio=increase,crop={W}:{H}"
            z = s.get("zoom")
            if z:
                n, ramp = max(1, int(round(dur * F))), max(1, int(0.6 * F))
                S, cx, cy = float(z.get("scale", 1.6)), float(z.get("x", 0.5)), float(z.get("y", 0.5))
                chain += (f",scale={W * 2}:{H * 2},zoompan=z='1+({S}-1)*min(1,on/{ramp})*min(1,({n}-on)/{ramp})':"
                          f"x='max(0,min(iw-iw/zoom,iw*{cx}-iw/zoom/2))':y='max(0,min(ih-ih/zoom,ih*{cy}-ih/zoom/2))':d=1:s={W}x{H}:fps={F}")
            chain += ",setsar=1,format=yuv420p[v0]"
    # words: a title that fades in, and captions a few words at a time
    layers = []
    if "card" in s:
        layers.append((s["card"], "card", 0, dur, s.get("sub")))
    elif s.get("text"):
        layers.append((s["text"], "top", 0, dur, None))
    for c in (s.get("captions") or (caption_chunks(s["caption"], dur) if s.get("caption") else [])):
        layers.append((c["text"], "bottom", float(c["from"]), min(float(c["to"]), dur), None))
    last = "v0"
    for k, (text, where, a, b, sub) in enumerate(layers):
        png = os.path.join(work, f"scene{i:02d}-{k}.png")
        text_layer(png, W, H, text, where, accent, chosen, sub)
        inputs += ["-loop", "1", "-framerate", f"{F}", "-t", f"{dur}", "-i", png]
        idx = sum(1 for x in inputs if x == "-i") - 1
        fade = ",fade=t=in:st=0:d=0.35:alpha=1" if where != "bottom" else ""
        chain += f";[{idx}:v]format=rgba{fade}[t{k}];[{last}][t{k}]overlay=0:0:enable='between(t,{a},{b})'[v{k + 1}]"
        last = f"v{k + 1}"
    if not sound:
        inputs += ["-f", "lavfi", "-t", f"{dur}", "-i", "anullsrc=r=48000:cl=stereo"]
        sound = f"[{sum(1 for x in inputs if x == '-i') - 1}:a]anull[a]"
    run(inputs + ["-filter_complex", chain + ";" + sound, "-map", f"[{last}]", "-map", "[a]", "-t", f"{dur}", "-r", f"{F}",
                  "-c:v", "libx264", "-preset", "veryfast", "-crf", "17", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "192k", "-ar", "48000", out], quiet=False)
    return out, probe(out)["seconds"] or dur


def make(plan, base, out):
    W, H = frame_of(plan, base)
    F = int(plan.get("fps", 30))
    work = tempfile.mkdtemp(prefix="chat-video-")
    try:
        parts = []
        for i, s in enumerate(plan["scenes"]):
            print(f"scene {i + 1} of {len(plan['scenes'])}", flush=True)
            parts.append(render_scene(i, s, plan, base, work, W, H, F))
        inputs, chain, v, a, at = [], "", "[0:v]", "[0:a]", parts[0][1]
        for path, _ in parts:
            inputs += ["-i", path]
        for k in range(1, len(parts)):
            kind = plan["scenes"][k].get("transition", "cut")
            t = 2.0 / F if kind == "cut" else min(0.5, parts[k][1] / 3, parts[k - 1][1] / 3)
            chain += f"{v}[{k}:v]xfade=transition={XFADE[kind]}:duration={t:.3f}:offset={at - t:.3f}[v{k}];{a}[{k}:a]acrossfade=d={max(t, 0.03):.3f}[a{k}];"
            v, a, at = f"[v{k}]", f"[a{k}]", at + parts[k][1] - t
        total, mix, n = at, [a], len(parts)
        for key, default in (("voice", 1.0), ("music", 0.25)):
            item = plan.get(key)
            if not item:
                continue
            inputs += (["-stream_loop", "-1"] if key == "music" else []) + ["-i", os.path.abspath(os.path.join(base, item["file"]))]
            fade = f",afade=t=out:st={max(0, total - 1.5):.2f}:d=1.5" if key == "music" else ""
            chain += f"[{n}:a]volume={float(item.get('volume', default))},aresample=48000,aformat=channel_layouts=stereo,atrim=0:{total:.2f}{fade}[x{n}];"
            mix.append(f"[x{n}]")
            n += 1
        chain += f"{''.join(mix)}amix=inputs={len(mix)}:duration=first:normalize=0,loudnorm=I=-14:TP=-1.5:LRA=11[out]"
        vmap = v if v.startswith("[v") else "0:v"
        run(inputs + ["-filter_complex", chain, "-map", vmap, "-map", "[out]", "-t", f"{total:.2f}", "-c:v", "libx264", "-preset", "medium",
                      "-crf", "20", "-pix_fmt", "yuv420p", "-r", f"{F}", "-c:a", "aac", "-b:a", "160k", "-ar", "48000", "-movflags", "+faststart", out], quiet=False)
    finally:
        shutil.rmtree(work, ignore_errors=True)
    # the check: the file that goes to the user is the size, length and sound that were asked for
    got, fails = probe(out), []
    if (got["width"], got["height"]) != (W, H):
        fails.append(f"picture is {got['width']} x {got['height']}, asked {W} x {H}")
    if not got["seconds"] or abs(got["seconds"] - total) > 0.6:
        fails.append(f"length is {got['seconds']} s, planned {total:.1f} s")
    seen = re.findall(r"time=(\d+):(\d+):(\d+\.\d+)", run(["-i", out, "-map", "0:v", "-c", "copy", "-f", "null", "-"]).stderr)
    picture = int(seen[-1][0]) * 3600 + int(seen[-1][1]) * 60 + float(seen[-1][2]) if seen else 0
    if abs(picture - total) > 0.6:
        fails.append(f"the picture lasts {picture:.1f} s of {total:.1f} s")
    if not got["sound"]:
        fails.append("there is no sound track")
    print(f"\n{out}: {W} x {H}, {F} fps, {got['seconds']} seconds, {os.path.getsize(out) / 1048576:.1f} MB")
    if fails:
        die("check FAIL: " + "; ".join(fails))
    print("check PASS")


def doctor():
    ok = True
    print("ffmpeg:", FFMPEG or "NOT FOUND (try: pip install imageio-ffmpeg; without it this sandbox cannot edit video)")
    ok = ok and bool(FFMPEG)
    try:
        import PIL
        from PIL import features
        print("Pillow:", PIL.__version__, "| joins Hindi letters correctly:", "yes" if features.check("raqm") else "no")
    except Exception:
        print("Pillow: NOT FOUND (try: pip install pillow; without it there are no words on the picture)")
        ok = False
    print("typeface for English:", pick_font("abc") or "none found (a plain built-in one is used)")
    print("typeface for Hindi:", pick_font("\u0915") or "none found (ask the user to drop a Devanagari .ttf and name it in \"font\")")
    print("words in Hindi and other Indian scripts:", "can be drawn" if can_join() else "CANNOT be drawn here; a plan with them is refused, so use Roman letters")
    if FFMPEG:
        have = run(["-filters"]).stdout
        missing = [f for f in ("xfade", "zoompan", "acrossfade", "loudnorm", "overlay") if f" {f} " not in have]
        print("ffmpeg steps missing:", ", ".join(missing) or "none")
        ok = ok and not missing
    print("READY" if ok else "NOT READY")
    return 0 if ok else 1


def main(argv):
    if not argv or argv[0] in ("-h", "--help"):
        print(__doc__)
        return 0
    if argv[0] == "--doctor":
        return doctor()
    if not FFMPEG:
        die("No ffmpeg program in this sandbox. Try: pip install imageio-ffmpeg. If that fails, tell the user this chat app cannot edit video.", 2)
    if argv[0] == "--probe":
        for f in argv[1:]:
            print(json.dumps(probe(f)))
        return 0
    plan_path = argv[0]
    with open(plan_path, encoding="utf-8") as fh:
        plan = json.load(fh)
    base = os.path.dirname(os.path.abspath(plan_path))
    out = os.path.abspath(argv[argv.index("--out") + 1]) if "--out" in argv else os.path.join(base, os.path.splitext(os.path.basename(plan_path))[0] + ".mp4")
    root = os.path.abspath(argv[argv.index("--files") + 1]) if "--files" in argv else base
    bad = problems(plan, base, root)
    if bad:
        die("The plan is not ready:\n" + "\n".join("  - " + b for b in bad), 2)
    make(plan, base, out)
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
