"""The things Jarvis can do on your PC.

Each tool has a schema (what Claude sees) and a handler (what runs here).
Tools listed in config.confirm_tools ask you first; you can answer by voice
or keyboard.
"""

import base64
import io
import os
import platform
import shutil
import subprocess
import sys
import webbrowser
from datetime import datetime
from pathlib import Path
from typing import Callable

from memory import MemoryStore

IS_WINDOWS = sys.platform.startswith("win")
IS_MAC = sys.platform == "darwin"
MAX_OUTPUT = 12_000


def _schema(props: dict, required: list[str]) -> dict:
    return {"type": "object", "properties": props, "required": required}


TOOL_DEFS = [
    {
        "name": "remember",
        "description": (
            "Save a lasting fact about the user or their world to long-term memory: "
            "preferences, people, projects, routines, plans, anything they would "
            "expect you to know next week. Save one self-contained fact per call."
        ),
        "input_schema": _schema(
            {
                "fact": {"type": "string", "description": "The fact, written so it makes sense on its own."},
                "category": {"type": "string", "description": "Short topic, e.g. people, preferences, work, school, health, pc."},
            },
            ["fact"],
        ),
    },
    {
        "name": "forget",
        "description": "Delete a saved memory by its #id, e.g. when it is wrong or the user asks.",
        "input_schema": _schema({"memory_id": {"type": "integer"}}, ["memory_id"]),
    },
    {
        "name": "search_memory",
        "description": "Search long-term memory by keywords.",
        "input_schema": _schema({"query": {"type": "string"}}, ["query"]),
    },
    {
        "name": "run_command",
        "description": (
            "Run a shell command on the user's PC and return its output. On Windows this is "
            "PowerShell; on macOS/Linux it is the default shell. Use it for anything the "
            "other tools do not cover: file management, system settings, installing things, "
            "scripts. Prefer short, non-interactive commands. Times out after 120 s."
        ),
        "input_schema": _schema(
            {
                "command": {"type": "string"},
                "reason": {"type": "string", "description": "One short sentence, read aloud when asking permission."},
            },
            ["command", "reason"],
        ),
    },
    {
        "name": "open",
        "description": (
            "Open a website, file, folder, or app. Accepts a URL, a path, or an app name "
            "(e.g. 'notepad', 'spotify', 'Calculator')."
        ),
        "input_schema": _schema({"target": {"type": "string"}}, ["target"]),
    },
    {
        "name": "read_file",
        "description": "Read a text file from the PC.",
        "input_schema": _schema({"path": {"type": "string"}}, ["path"]),
    },
    {
        "name": "write_file",
        "description": "Create or overwrite a text file on the PC.",
        "input_schema": _schema(
            {"path": {"type": "string"}, "content": {"type": "string"}},
            ["path", "content"],
        ),
    },
    {
        "name": "list_directory",
        "description": "List the files and folders in a directory. '~' is the user's home folder.",
        "input_schema": _schema({"path": {"type": "string"}}, ["path"]),
    },
    {
        "name": "system_status",
        "description": "Get CPU, memory, disk and battery status, the OS, and the current time.",
        "input_schema": _schema({}, []),
    },
    {
        "name": "screenshot",
        "description": "Take a screenshot of the user's screen so you can see what they are looking at.",
        "input_schema": _schema({}, []),
    },
    {
        "name": "type_text",
        "description": "Type text into whatever window currently has focus, as if on the keyboard.",
        "input_schema": _schema({"text": {"type": "string"}}, ["text"]),
    },
    {
        "name": "press_keys",
        "description": (
            "Press a key or a key combination, e.g. ['ctrl','c'], ['alt','tab'], ['win','d'], "
            "['volumeup'], ['volumedown'], ['volumemute'], ['playpause'], ['nexttrack']."
        ),
        "input_schema": _schema(
            {"keys": {"type": "array", "items": {"type": "string"}}},
            ["keys"],
        ),
    },
]

# Media keys are harmless, so press_keys skips confirmation for them.
MEDIA_KEYS = {"volumeup", "volumedown", "volumemute", "playpause", "nexttrack", "prevtrack", "stop"}


class ToolError(Exception):
    pass


class Toolbox:
    def __init__(self, memory: MemoryStore, confirm: Callable[[str], bool], confirm_tools: list[str], auto_approve: bool):
        self.memory = memory
        self.confirm = confirm
        self.confirm_tools = set(confirm_tools)
        self.auto_approve = auto_approve

    def run(self, name: str, args: dict):
        """Returns tool_result content (a string or a list of blocks). Raises ToolError."""
        handler = getattr(self, f"_t_{name}", None)
        if handler is None:
            raise ToolError(f"Unknown tool: {name}")
        if not isinstance(args, dict):
            raise ToolError("Tool input must be an object.")
        if self._needs_confirm(name, args):
            if not self.confirm(self._describe(name, args)):
                return "The user declined. Do not retry this action unless they ask again."
        return handler(**args)

    def _needs_confirm(self, name: str, args: dict) -> bool:
        if self.auto_approve or name not in self.confirm_tools:
            return False
        if name == "press_keys":
            keys = [str(k).lower() for k in args.get("keys", [])]
            return not (keys and all(k in MEDIA_KEYS for k in keys))
        return True

    @staticmethod
    def _describe(name: str, args: dict) -> str:
        if name == "run_command":
            return f"{args.get('reason', 'Run a command')}\n    $ {args.get('command', '')}"
        if name == "write_file":
            return f"Write {len(args.get('content', ''))} characters to {args.get('path')}"
        if name == "type_text":
            return f"Type: {args.get('text', '')[:200]}"
        if name == "press_keys":
            return f"Press {'+'.join(args.get('keys', []))}"
        return f"{name} {args}"

    # --- memory -----------------------------------------------------------

    def _t_remember(self, fact: str, category: str = "general"):
        mid = self.memory.add(fact, category)
        return f"Saved as memory #{mid}."

    def _t_forget(self, memory_id: int):
        if not self.memory.remove(int(memory_id)):
            raise ToolError(f"No memory #{memory_id}.")
        return f"Forgot memory #{memory_id}."

    def _t_search_memory(self, query: str):
        hits = self.memory.search(query)
        if not hits:
            return "No matching memories."
        return "\n".join(f"#{m['id']} [{m['category']}, {m['saved']}] {m['text']}" for m in hits)

    # --- PC ---------------------------------------------------------------

    def _t_run_command(self, command: str, reason: str = ""):
        if IS_WINDOWS:
            argv = ["powershell", "-NoProfile", "-NonInteractive", "-Command", command]
            proc = subprocess.run(argv, capture_output=True, text=True, timeout=120, errors="replace")
        else:
            proc = subprocess.run(command, shell=True, capture_output=True, text=True, timeout=120, errors="replace")
        out = (proc.stdout or "") + (("\n[stderr]\n" + proc.stderr) if proc.stderr else "")
        out = out.strip() or "(no output)"
        if len(out) > MAX_OUTPUT:
            out = out[:MAX_OUTPUT] + f"\n... [{len(out) - MAX_OUTPUT} more characters cut]"
        return f"exit code {proc.returncode}\n{out}"

    def _t_open(self, target: str):
        target = target.strip()
        if target.startswith(("http://", "https://", "www.")):
            webbrowser.open(target if "://" in target else "https://" + target)
            return f"Opened {target} in the browser."
        path = Path(os.path.expanduser(target))
        try:
            if IS_WINDOWS:
                # startfile handles paths, URLs and registered app names (notepad, spotify, ...)
                os.startfile(str(path) if path.exists() else target)  # type: ignore[attr-defined]
            elif IS_MAC:
                argv = ["open", str(path)] if path.exists() else ["open", "-a", target]
                subprocess.run(argv, check=True, capture_output=True)
            elif path.exists():
                subprocess.Popen(["xdg-open", str(path)])
            elif shutil.which(target):
                subprocess.Popen([target], start_new_session=True)
            else:
                raise ToolError(f"Can't find '{target}'. Try a full path, or run_command to locate it.")
        except (OSError, subprocess.CalledProcessError) as e:
            raise ToolError(f"Couldn't open '{target}': {e}") from e
        return f"Opened {target}."

    def _t_read_file(self, path: str):
        p = Path(os.path.expanduser(path))
        if not p.is_file():
            raise ToolError(f"No such file: {p}")
        text = p.read_text(encoding="utf-8", errors="replace")
        if len(text) > 60_000:
            text = text[:60_000] + f"\n... [{len(text) - 60_000} more characters cut]"
        return text

    def _t_write_file(self, path: str, content: str):
        p = Path(os.path.expanduser(path))
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_text(content, encoding="utf-8")
        return f"Wrote {len(content)} characters to {p}."

    def _t_list_directory(self, path: str):
        p = Path(os.path.expanduser(path or "~"))
        if not p.is_dir():
            raise ToolError(f"No such folder: {p}")
        entries = sorted(p.iterdir(), key=lambda e: (not e.is_dir(), e.name.lower()))
        lines = [f"{e.name}/" if e.is_dir() else e.name for e in entries[:300]]
        if len(entries) > 300:
            lines.append(f"... and {len(entries) - 300} more")
        return f"{p}\n" + "\n".join(lines)

    def _t_system_status(self):
        info = [
            f"time: {datetime.now():%A %d %B %Y, %H:%M}",
            f"os: {platform.system()} {platform.release()} ({platform.machine()})",
            f"home: {Path.home()}",
        ]
        try:
            import psutil
        except ImportError:
            info.append("(install psutil for CPU/memory/battery)")
            return "\n".join(info)
        mem = psutil.virtual_memory()
        disk = psutil.disk_usage(str(Path.home().anchor or "/"))
        info += [
            f"cpu: {psutil.cpu_percent(interval=0.5)}% of {psutil.cpu_count()} cores",
            f"memory: {mem.percent}% used of {mem.total / 2**30:.1f} GB",
            f"disk: {disk.percent}% used, {disk.free / 2**30:.0f} GB free",
        ]
        battery = psutil.sensors_battery() if hasattr(psutil, "sensors_battery") else None
        if battery:
            info.append(f"battery: {battery.percent:.0f}% ({'charging' if battery.power_plugged else 'on battery'})")
        return "\n".join(info)

    def _t_screenshot(self):
        try:
            import mss
            from PIL import Image
        except ImportError as e:
            raise ToolError("Screenshots need: pip install mss pillow") from e
        with mss.mss() as sct:
            shot = sct.grab(sct.monitors[1])
            img = Image.frombytes("RGB", shot.size, shot.rgb)
        img.thumbnail((1568, 1568))
        buf = io.BytesIO()
        img.save(buf, format="PNG")
        return [
            {
                "type": "image",
                "source": {"type": "base64", "media_type": "image/png", "data": base64.b64encode(buf.getvalue()).decode()},
            },
            {"type": "text", "text": f"Screenshot of the main monitor, scaled to {img.width}x{img.height}."},
        ]

    def _pyautogui(self):
        try:
            import pyautogui
        except ImportError as e:
            raise ToolError("Keyboard control needs: pip install pyautogui") from e
        return pyautogui

    def _t_type_text(self, text: str):
        self._pyautogui().write(text, interval=0.01)
        return "Typed."

    def _t_press_keys(self, keys: list):
        pag = self._pyautogui()
        keys = [str(k).lower() for k in keys]
        if len(keys) == 1:
            pag.press(keys[0])
        else:
            pag.hotkey(*keys)
        return f"Pressed {'+'.join(keys)}."
