@echo off
setlocal
cd /d "%~dp0"
if not exist ".venv\Scripts\python.exe" (
  py -3.11 -m venv .venv || goto fail
)
if not exist ".venv\ready" (
  .venv\Scripts\python.exe -m pip install mediapipe==0.10.21 opencv-contrib-python==4.11.0.86 numpy==1.26.4 || goto fail
  echo ready>.venv\ready
)
if not exist pose_landmarker_lite.task (
  curl.exe -fL --proto "=https" -o model.download "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task" || goto fail
  move /y model.download pose_landmarker_lite.task >nul || goto fail
)
if "%~1"=="" (
  .venv\Scripts\python.exe analyze.py
) else (
  .venv\Scripts\python.exe analyze.py "%~1"
)
if errorlevel 1 goto fail
pause
exit /b 0
:fail
echo Revisa el mensaje anterior. Se requiere Python 3.11 x64 con el iniciador py.
pause
exit /b 1
