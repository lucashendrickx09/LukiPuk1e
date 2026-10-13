"""J.A.R.V.I.S. - a voice assistant for your PC, powered by Claude.

    python main.py            talk to it (say "Jarvis, ..." to wake it)
    python main.py --text     type instead of talking (replies are still spoken)
    python main.py --help     all options
"""

import argparse
import os
import re
import sys
import time

import anthropic

from brain import Brain
from config import load_config
from memory import HistoryStore, MemoryStore
from tools import Toolbox
from voice import Listener, Speaker

EXIT_PHRASES = {"goodbye", "goodbye jarvis", "shut down jarvis", "jarvis shut down", "exit", "quit"}
SLEEP_PHRASES = {"go to sleep", "that's all", "that is all", "never mind", "nevermind", "thanks that's all"}
YES = re.compile(r"\b(yes|yeah|yep|sure|ok|okay|go ahead|do it|confirm|affirmative|please do)\b", re.I)


def _clean(text: str) -> str:
    return re.sub(r"[^\w\s']", "", text).strip().lower()


def main() -> None:
    p = argparse.ArgumentParser(description="J.A.R.V.I.S. voice assistant powered by Claude")
    p.add_argument("--text", action="store_true", help="type instead of speaking")
    p.add_argument("--mute", action="store_true", help="don't speak replies, just print them")
    p.add_argument("--stt", choices=["google", "whisper"], help="speech recogniser (overrides config)")
    p.add_argument("--model", help="Claude model id (overrides config)")
    p.add_argument("--effort", choices=["low", "medium", "high", "xhigh", "max"], help="how hard Claude thinks")
    p.add_argument("--auto-approve", action="store_true", help="run every action without asking first")
    p.add_argument("--new-conversation", action="store_true", help="archive the running conversation (saved facts are kept)")
    args = p.parse_args()

    cfg = load_config()
    if not cfg.api_key and not os.environ.get("ANTHROPIC_API_KEY"):
        print("No Claude API key yet. Get one at https://console.anthropic.com, then either\n"
              f"  - paste it into {cfg.data_dir / 'config.json'} as \"api_key\", or\n"
              "  - set the ANTHROPIC_API_KEY environment variable.")
        sys.exit(1)
    if args.stt:
        cfg.stt_engine = args.stt
    if args.model:
        cfg.model = args.model
    if args.effort:
        cfg.effort = args.effort
    if args.auto_approve:
        cfg.auto_approve = True

    memory = MemoryStore(cfg.data_dir / "memories.json")
    history = HistoryStore(cfg.data_dir / "history.json")
    if args.new_conversation:
        archived = history.archive()
        if archived:
            print(f"Old conversation archived to {archived}")

    speaker = Speaker(rate=cfg.tts_rate, muted=args.mute)
    listener = None if args.text else Listener(cfg.stt_engine, cfg.whisper_model)

    def confirm(description: str) -> bool:
        print(f"\n[permission] {description}")
        if listener is None:
            return input("Allow? [y/N] ").strip().lower() in {"y", "yes"}
        speaker.say(f"May I? {description.splitlines()[0]}")
        print("(say yes or no)")
        answer = listener.listen(timeout=8, phrase_limit=5) or ""
        print(f"  heard: {answer!r}")
        return bool(YES.search(answer)) and "no" not in _clean(answer).split()

    toolbox = Toolbox(memory, confirm, cfg.confirm_tools, cfg.auto_approve)
    brain = Brain(cfg, memory, history, toolbox)

    def status(name: str, tool_input: dict) -> None:
        detail = tool_input.get("command") or tool_input.get("target") or tool_input.get("path") or ""
        print(f"  ... {name} {detail}".rstrip())

    def handle(command: str) -> bool:
        """Returns False when Jarvis should shut down."""
        cleaned = _clean(command)
        if cleaned in EXIT_PHRASES:
            speaker.say(f"Goodbye, {cfg.user_title}.")
            return False
        if cleaned in {"memories", "/memories"}:
            print(memory.as_prompt())
            return True
        try:
            reply = brain.ask(command, on_status=status)
        except anthropic.AuthenticationError:
            print("Claude rejected the API key. Set ANTHROPIC_API_KEY, or put it in "
                  f"{cfg.data_dir / 'config.json'} as \"api_key\".")
            return False
        except anthropic.RateLimitError:
            reply = "I'm being rate limited by the API. Give me a moment and ask again."
        except anthropic.BadRequestError as e:
            print(f"(API said: {e.message})")
            reply = ("The API rejected that request. If it keeps happening, restart me with "
                     "--new-conversation; I'll keep everything I've saved about you.")
        except anthropic.APIStatusError as e:
            reply = f"The API returned an error, status {e.status_code}. Try again in a moment."
        except anthropic.APIConnectionError:
            reply = "I can't reach the API. Check the internet connection."
        speaker.say(reply)
        return True

    if not cfg.auto_approve:
        print("Actions that change things (commands, file writes, typing) will ask you first.")

    if listener is None:
        print("Text mode. Type to talk; 'memories' lists what I've saved; 'quit' exits.")
        speaker.say(f"Online and ready, {cfg.user_title}.")
        while True:
            try:
                line = input("you> ").strip()
            except (EOFError, KeyboardInterrupt):
                break
            if line and not handle(line):
                break
        return

    wake = [w.lower() for w in cfg.wake_words]
    speaker.say(f"Online and ready, {cfg.user_title}. Say Jarvis when you need me.")
    awake_until = 0.0
    while True:
        try:
            heard = listener.listen()
        except KeyboardInterrupt:
            break
        if not heard:
            continue
        lowered = heard.lower()
        if time.time() < awake_until:
            command = heard
        else:
            hit = next((w for w in wake if re.search(rf"\b{re.escape(w)}\b", lowered)), None)
            if not hit:
                continue
            # Keep whatever came after the wake word: "Jarvis, open Spotify" -> "open Spotify"
            command = re.split(rf"\b{re.escape(hit)}\b", heard, maxsplit=1, flags=re.I)[1].strip(" ,.!?")
            if not command:
                speaker.say(f"Yes, {cfg.user_title}?")
                command = listener.listen(timeout=8) or ""
                if not command:
                    continue
        print(f"you: {command}")
        if _clean(command) in SLEEP_PHRASES:
            speaker.say("Very good.")
            awake_until = 0.0
            continue
        try:
            if not handle(command):
                break
        except KeyboardInterrupt:
            print("\n(interrupted)")
        awake_until = time.time() + cfg.follow_up_seconds


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        sys.exit(0)
