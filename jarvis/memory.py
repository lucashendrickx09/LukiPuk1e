"""Jarvis's two kinds of memory.

MemoryStore   durable facts ("Lucas's sister is called Emma") that are loaded
              into every session's system prompt.
HistoryStore  the whole conversation, saved after every turn so Jarvis picks
              up where it left off. Server-side compaction summarises it when
              it gets long, so it can keep growing forever.
"""

import json
import os
import re
import tempfile
from datetime import datetime
from pathlib import Path


def _write_json(path: Path, data) -> None:
    # Write to a temp file and swap it in, so a crash never leaves half a file.
    fd, tmp = tempfile.mkstemp(dir=path.parent, suffix=".tmp")
    with os.fdopen(fd, "w", encoding="utf-8") as f:
        json.dump(data, f, indent=1, ensure_ascii=False)
    os.replace(tmp, path)


class MemoryStore:
    def __init__(self, path: Path):
        self.path = path
        self.items: list[dict] = []
        if path.exists():
            self.items = json.loads(path.read_text(encoding="utf-8") or "[]")

    def _next_id(self) -> int:
        return max((m["id"] for m in self.items), default=0) + 1

    def add(self, text: str, category: str = "general") -> int:
        item = {
            "id": self._next_id(),
            "text": text.strip(),
            "category": category.strip() or "general",
            "saved": datetime.now().strftime("%Y-%m-%d"),
        }
        self.items.append(item)
        _write_json(self.path, self.items)
        return item["id"]

    def remove(self, memory_id: int) -> bool:
        before = len(self.items)
        self.items = [m for m in self.items if m["id"] != memory_id]
        if len(self.items) == before:
            return False
        _write_json(self.path, self.items)
        return True

    def search(self, query: str, limit: int = 20) -> list[dict]:
        words = set(re.findall(r"\w+", query.lower()))
        scored = []
        for m in self.items:
            hay = set(re.findall(r"\w+", f"{m['text']} {m['category']}".lower()))
            score = len(words & hay)
            if score:
                scored.append((score, m))
        scored.sort(key=lambda s: -s[0])
        return [m for _, m in scored[:limit]]

    def as_prompt(self) -> str:
        if not self.items:
            return "(nothing saved yet)"
        by_cat: dict[str, list[dict]] = {}
        for m in self.items:
            by_cat.setdefault(m["category"], []).append(m)
        lines = []
        for cat in sorted(by_cat):
            lines.append(f"## {cat}")
            lines += [f"- [#{m['id']}, {m['saved']}] {m['text']}" for m in by_cat[cat]]
        return "\n".join(lines)


class HistoryStore:
    def __init__(self, path: Path):
        self.path = path
        self.messages: list[dict] = []
        if path.exists():
            self.messages = json.loads(path.read_text(encoding="utf-8") or "[]")

    def append(self, role: str, content) -> None:
        self.messages.append({"role": role, "content": content})

    def save(self) -> None:
        _write_json(self.path, self.messages)

    def archive(self) -> Path | None:
        """Move the current history aside and start fresh. Facts are kept."""
        if not self.path.exists():
            self.messages = []
            return None
        stamp = datetime.now().strftime("%Y%m%d-%H%M%S")
        dest = self.path.with_name(f"history-{stamp}.json")
        os.replace(self.path, dest)
        self.messages = []
        return dest
