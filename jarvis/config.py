"""Settings for Jarvis.

Everything Jarvis keeps lives in one folder (default ``~/.jarvis``):
  config.json    optional settings, see DEFAULTS below
  memories.json  long-term facts Jarvis has saved about you
  history.json   the full running conversation, carried across restarts
"""

import json
import os
from dataclasses import dataclass, field, fields
from pathlib import Path

DATA_DIR = Path(os.environ.get("JARVIS_HOME", Path.home() / ".jarvis"))


@dataclass
class Config:
    # Claude
    api_key: str = ""  # empty -> the SDK reads ANTHROPIC_API_KEY
    model: str = "claude-opus-5-5"
    effort: str = "medium"  # low | medium | high | xhigh | max
    # Voice
    stt_engine: str = "google"  # google (free, online) | whisper (local, pip install faster-whisper)
    whisper_model: str = "base.en"
    wake_words: list = field(default_factory=lambda: ["jarvis", "jervis", "jarvus", "service"])
    follow_up_seconds: int = 20  # after replying, keep listening this long without the wake word
    tts_rate: int = 185
    # Name Jarvis should call you; it learns this on its own too
    user_title: str = "sir"
    # Actions that need a yes before Jarvis does them
    confirm_tools: list = field(
        default_factory=lambda: ["run_command", "write_file", "type_text", "press_keys"]
    )
    auto_approve: bool = False  # true skips every confirmation; only do this if you trust it

    @property
    def data_dir(self) -> Path:
        return DATA_DIR


def load_config() -> Config:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    path = DATA_DIR / "config.json"
    cfg = Config()
    if not path.exists():
        # Write the defaults out so there is a file to edit.
        known = {f.name: getattr(cfg, f.name) for f in fields(cfg)}
        path.write_text(json.dumps(known, indent=2))
        return cfg
    data = json.loads(path.read_text() or "{}")
    for f in fields(cfg):
        if f.name in data:
            setattr(cfg, f.name, data[f.name])
    return cfg
