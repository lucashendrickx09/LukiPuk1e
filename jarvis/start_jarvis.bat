@echo off
rem Double-click to start Jarvis on Windows. First run sets everything up.
cd /d "%~dp0"
if not exist .venv (
    echo Setting up Jarvis for the first time...
    py -3 -m venv .venv || python -m venv .venv
    .venv\Scripts\python -m pip install --upgrade pip
    .venv\Scripts\python -m pip install -r requirements.txt
)
.venv\Scripts\python main.py %*
pause
