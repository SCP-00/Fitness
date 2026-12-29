"""Integration check using a public pose still and a negative control in a temporary directory."""
from pathlib import Path
import hashlib
import json
import sys
from tempfile import TemporaryDirectory

import cv2
import numpy as np
from analyze import analyze


def write_clip(path, image):
    height, width = image.shape[:2]
    stream = cv2.VideoWriter(str(path), cv2.VideoWriter_fourcc(*"MJPG"), 20, (width, height))
    try:
        assert stream.isOpened()
        for _ in range(16):
            stream.write(image)
    finally:
        stream.release()


if __name__ == "__main__":
    model, fixture = map(Path, sys.argv[1:])
    with TemporaryDirectory() as directory:
        folder = Path(directory)
        image = cv2.imread(str(fixture))
        assert image is not None
        image = image[:image.shape[0]//2*2, :image.shape[1]//2*2]
        video = folder / "reference.avi"
        write_clip(video, image)
        analyze(video, model)
        data = json.loads((folder / "reference.avi.pose.json").read_text())
        assert data["format"] == "OptiGainPose1"
        assert data["sha256"] == hashlib.sha256(video.read_bytes()).hexdigest()
        assert (data["height"], data["width"]) == image.shape[:2]
        times = [t for t, _ in data["frames"]]
        assert times == sorted(set(times)) and times[0] == 0
        valid = [p for _, p in data["frames"] if p and len(p) == 33 and
                 all(p[i][2] >= .7 for i in (11, 13, 15))]
        assert len(valid) >= 3, "Insufficient visible shoulder, elbow and wrist"
        blank = folder / "empty.avi"
        write_clip(blank, np.zeros_like(image))
        try:
            analyze(blank, model)
        except ValueError as exc:
            assert "una sola persona" in str(exc)
        else:
            raise AssertionError("Empty frames reported as a person")
        assert not (folder / "empty.avi.pose.json").exists()
        print("PASS", len(valid), "tracked frames, no track for empty scene")
