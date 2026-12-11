"""Finds where the speaker's face is in a stretch of a video, so a wide clip cut to a
tall frame keeps the person in it. Run by make.mjs:
    uv run --with opencv-python-headless==4.14.0.94 faces.py <video> <out.json> <start> <end>
    python faces.py ...          (after: pip install opencv-python-headless)

Looks at up to 16 frames across the stretch with OpenCV's own face finder (it ships with
the package; nothing is downloaded or sent). Writes
{ found, frames, faces: [{ t, x, y, w }] } with x, y the face's centre and w its width,
as shares of the picture.
"""
import json
import sys


def main():
    if len(sys.argv) < 5:
        print(__doc__)
        return 2
    video, out, start, end = sys.argv[1], sys.argv[2], float(sys.argv[3]), float(sys.argv[4])
    try:
        import cv2
    except ImportError:
        print("OpenCV is not installed. Install uv (docs.astral.sh/uv), or: pip install opencv-python-headless", file=sys.stderr)
        return 3
    finder = cv2.CascadeClassifier(cv2.data.haarcascades + "haarcascade_frontalface_default.xml")
    cap = cv2.VideoCapture(video)
    if not cap.isOpened():
        print(f"cannot open {video}", file=sys.stderr)
        return 1
    n = max(2, min(16, int((end - start) / 0.75) + 1))
    faces, frames = [], 0
    for i in range(n):
        t = start + (end - start) * (i + 0.5) / n
        cap.set(cv2.CAP_PROP_POS_MSEC, t * 1000)
        ok, frame = cap.read()
        if not ok:
            continue
        frames += 1
        h, w = frame.shape[:2]
        scale = 640 / max(w, h)
        small = cv2.resize(frame, (int(w * scale), int(h * scale))) if scale < 1 else frame
        gray = cv2.equalizeHist(cv2.cvtColor(small, cv2.COLOR_BGR2GRAY))
        side = int(min(gray.shape[:2]) * 0.08)
        found = finder.detectMultiScale(gray, scaleFactor=1.1, minNeighbors=6, minSize=(side, side))
        if len(found):
            x, y, fw, fh = max(found, key=lambda r: r[2] * r[3])  # the largest face is the speaker
            gh, gw = gray.shape[:2]
            faces.append({"t": round(t, 2), "x": round((x + fw / 2) / gw, 4), "y": round((y + fh / 2) / gh, 4), "w": round(fw / gw, 4)})
    cap.release()
    with open(out, "w", encoding="utf-8") as f:
        json.dump({"found": len(faces), "frames": frames, "faces": faces}, f)
    print(f"face found in {len(faces)} of {frames} frames")
    return 0


if __name__ == "__main__":
    sys.exit(main())
