"""Public moving reference for CI only. Never invoked by the offline analyzer."""
import hashlib
import json
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory
from urllib.request import urlopen

import cv2
from analyze import analyze

BASE = "https://raw.githubusercontent.com/tensorflow/tfjs-models/c731b9ebbd6f4c9e8bf99b0df76bbdbf9c25b07f/pose-detection/test_data/"


def fixture(folder, name, expected):
    with urlopen(BASE + name, timeout=45) as response:
        data = response.read(1_000_000)
    blob = b"blob %d\0" % len(data) + data
    if hashlib.sha1(blob).hexdigest() != expected:
        raise ValueError("Unexpected reference file")
    path = folder / name
    path.write_bytes(data)
    return path


def check(folder, model):
    clip = fixture(folder, "pose_squats.mp4", "83bd13d1e14938d190dd16584487de33d576ea2b")
    ref = fixture(folder, "pose_squats.full.json", "a1eea2ca709b4b6e3de2c8eb876c9675ffd5d497")
    source = cv2.VideoCapture(str(clip))
    times = []
    try:
        while source.read()[0]:
            times.append(round(source.get(cv2.CAP_PROP_POS_MSEC)))
    finally:
        source.release()
    labels = json.loads(ref.read_text())
    print("Reference frames", len(labels), "decoded", len(times), "duration ms", times[-1], flush=True)
    assert len(times) == len(labels)
    analyze(clip, model)
    ref.write_text(json.dumps([[t - times[0], row] for t, row in zip(times, labels)]))
    subprocess.run(["node", str(Path(__file__).with_suffix(".mjs")), str(clip), str(ref)], check=True)


if __name__ == "__main__":
    with TemporaryDirectory() as tmp:
        check(Path(tmp), Path(sys.argv[1]))
