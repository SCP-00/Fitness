"""Generate a local OptiGain pose track. No network calls or saved images."""
import argparse
import hashlib
import json
import math
from pathlib import Path


def landmarks(result):
    if len(result.pose_landmarks) != 1:
        return None
    pose = result.pose_landmarks[0]
    if len(pose) != 33:
        return None
    def encode(p):
        values = (p.x, p.y, min(p.visibility or 0, p.presence or 0))
        return [round(v, 5) for v in values] if all(map(math.isfinite, values)) else [0,0,0]
    return [encode(p) for p in pose]


def analyze(path, model):
    import mediapipe as mp
    import cv2
    if path.stat().st_size > 256*1024**2:
        raise ValueError("Usa un clip de hasta 256 MiB.")
    with path.open("rb") as video:
        digest = hashlib.file_digest(video,"sha256").hexdigest()
    vision = mp.tasks.vision
    options = vision.PoseLandmarkerOptions(
        base_options=mp.tasks.BaseOptions(model_asset_path=str(model)),
        running_mode=vision.RunningMode.VIDEO, num_poses=2,
        min_pose_detection_confidence=.6, min_tracking_confidence=.6)
    reader = cv2.VideoCapture(str(path.resolve()),cv2.CAP_FFMPEG)
    frames = []
    try:
        if not reader.isOpened():
            raise ValueError("No se pudo decodificar el vídeo.")
        reader.set(cv2.CAP_PROP_ORIENTATION_AUTO,1)
        with vision.PoseLandmarker.create_from_options(options) as tracker:
            start = None
            previous = -1
            while True:
                ok, frame = reader.read()
                if not ok:
                    break
                pts = round(reader.get(cv2.CAP_PROP_POS_MSEC))
                if start is None:
                    start = pts
                    h,w = frame.shape[:2]
                t = pts-start
                if t<=previous or t>300000 or frame.shape[:2]!=(h,w):
                    raise ValueError("Usa un vídeo de hasta 5 minutos con tiempos válidos y resolución fija.")
                previous=t
                if frames and t-frames[-1][0]<48:
                    continue
                if max(w,h)>960:
                    ratio=960/max(w,h)
                    frame=cv2.resize(frame,None,fx=ratio,fy=ratio,interpolation=cv2.INTER_AREA)
                rgb=cv2.cvtColor(frame,cv2.COLOR_BGR2RGB)
                image=mp.Image(image_format=mp.ImageFormat.SRGB,data=rgb)
                frames.append([t,landmarks(tracker.detect_for_video(image,t))])
    finally:
        reader.release()
    if sum(p is not None for _,p in frames)<3:
        raise ValueError("Faltan fotogramas con una sola persona visible.")
    data=dict(format="OptiGainPose1",sha256=digest,width=w,height=h,frames=frames)
    output=path.with_name(path.name+".pose.json")
    with output.open("x",encoding="utf8") as file:
        json.dump(data,file,separators=(",",":"),allow_nan=False)
    print("Trayectoria privada guardada en",output)


if __name__=="__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("video",nargs="?",type=Path)
    parser.add_argument("--model",type=Path,default=Path(__file__).with_name("pose_landmarker_lite.task"))
    args=parser.parse_args()
    if not args.video:
        from tkinter import Tk,filedialog
        root=Tk()
        root.withdraw()
        selected=filedialog.askopenfilename(title="Selecciona una serie de OptiGain")
        if not selected:
            raise SystemExit()
        args.video=Path(selected)
    analyze(args.video,args.model)
