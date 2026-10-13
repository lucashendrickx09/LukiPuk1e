"""The part that talks to Claude: builds the prompt, runs the tool loop, and
keeps the conversation history in step with what the API returned."""

import platform
from datetime import datetime
from pathlib import Path

import anthropic

from config import Config
from memory import HistoryStore, MemoryStore
from tools import TOOL_DEFS, ToolError, Toolbox

BETAS = [
    "compact-2026-01-12",  # summarise old history server-side so it never overflows
    "server-side-fallback-2026-07-01",  # if Claude declines, retry on a fallback model
]
MAX_STEPS = 25  # tool calls per request before Jarvis stops and reports back

SYSTEM_TEMPLATE = """You are J.A.R.V.I.S., a personal AI assistant running on the user's own computer. \
You talk to them by voice: they speak, a speech recogniser transcribes it (expect the odd misheard word), \
and your reply is read aloud by a text-to-speech voice.

How to talk
- Latency-sensitive; begin your visible answer immediately.
- Be brief and natural, like a capable butler with dry wit: usually one to three sentences. \
Address them as "{title}" now and then, not every line.
- No markdown, bullet points, code blocks, emoji, or URLs in what you say. Spell things the way they \
should be spoken. If they need a long text, write it to a file or open it rather than reading it out.
- When you act, do it, then say in a few words what you did. Don't narrate each step.

Memory
- This conversation carries on across restarts, and older parts get summarised automatically.
- Use the remember tool whenever you learn something that would still matter next week: their name, \
people in their life, preferences, schedule, projects, goals, how their PC is set up. Don't ask \
permission to remember ordinary facts, and don't announce every save. Use forget when a fact is \
wrong or out of date, then save the corrected one.
- Facts saved before this session started:
{memories}

Acting on the PC
- You control their {os} computer through tools. Home folder: {home}.
- run_command, write_file, type_text and press_keys may ask them for a yes first; if they decline, \
accept it and offer an alternative.
- Never do anything destructive or irreversible (deleting files, uninstalling, changing passwords, \
sending messages or money) unless they clearly asked for exactly that.
- Use web_search for anything current: news, weather, prices, scores, facts you aren't sure of.
- Use screenshot when they refer to something on their screen."""


def _block_to_param(block) -> dict:
    # The SDK's own serialiser keeps API field names (e.g. "from" on fallback
    # blocks) and drops fields the API didn't send, so the block round-trips.
    return block.to_dict()


class Brain:
    def __init__(self, cfg: Config, memory: MemoryStore, history: HistoryStore, toolbox: Toolbox):
        self.cfg = cfg
        self.memory = memory
        self.history = history
        self.toolbox = toolbox
        self.client = anthropic.Anthropic(api_key=cfg.api_key) if cfg.api_key else anthropic.Anthropic()
        self.tools = TOOL_DEFS + [{"type": "web_search_20260209", "name": "web_search", "max_uses": 5}]
        # Frozen for the session so the prompt cache keeps hitting; facts saved
        # mid-session are already in the conversation itself.
        self.system = SYSTEM_TEMPLATE.format(
            title=cfg.user_title,
            memories=memory.as_prompt(),
            os=f"{platform.system()} {platform.release()}",
            home=Path.home(),
        )

    def ask(self, text: str, on_status=None) -> str:
        """Send one thing the user said; run tools until Claude answers. Returns the spoken reply."""
        stamp = datetime.now().strftime("%a %d %b %Y %H:%M")
        self.history.append("user", f"[{stamp}] {text}")
        self.history.save()

        spoken: list[str] = []
        for _ in range(MAX_STEPS):
            response = self.client.beta.messages.create(
                model=self.cfg.model,
                max_tokens=16000,
                betas=BETAS,
                fallbacks="default",
                system=self.system,
                tools=self.tools,
                messages=self.history.messages,
                output_config={"effort": self.cfg.effort},
                context_management={"edits": [{"type": "compact_20260112"}]},
                cache_control={"type": "ephemeral"},
            )
            # Keep every block (thinking, compaction, fallback, tool calls) exactly as returned.
            self.history.append("assistant", [_block_to_param(b) for b in response.content])
            self.history.save()
            spoken += [b.text for b in response.content if b.type == "text" and b.text.strip()]

            if response.stop_reason == "refusal":
                return "I'm afraid I can't help with that one."
            if response.stop_reason == "pause_turn":
                continue  # a server tool (web search) needs another round; resend as is
            if response.stop_reason == "max_tokens" and any(b.type == "tool_use" for b in response.content):
                # The tool call was cut off mid-input, so it must not run; answer it with an error.
                self._answer_tool_calls(response.content, cut_off=True)
                continue
            if response.stop_reason != "tool_use":
                break
            self._answer_tool_calls(response.content, on_status=on_status)
        else:
            spoken.append("I've hit my step limit for one request. Tell me to carry on if you want me to keep going.")

        return " ".join(spoken).strip() or "Done."

    def _answer_tool_calls(self, content, cut_off: bool = False, on_status=None) -> None:
        results = []
        calls = [b for b in content if b.type == "tool_use"]
        try:
            for call in calls:
                if cut_off:
                    out, is_error = "Your tool input was cut off by the output limit. Send a shorter one.", True
                else:
                    if on_status:
                        on_status(call.name, call.input)
                    out, is_error = self._run_tool(call.name, call.input)
                results.append({"type": "tool_result", "tool_use_id": call.id, "content": out, "is_error": is_error})
        finally:
            # Every tool call needs an answer, even if we were interrupted (Ctrl+C),
            # or the saved history would be rejected next time.
            done = {r["tool_use_id"] for r in results}
            for call in calls:
                if call.id not in done:
                    results.append({"type": "tool_result", "tool_use_id": call.id, "content": "Interrupted by the user.", "is_error": True})
            self.history.append("user", results)
            self.history.save()

    def _run_tool(self, name: str, args: dict):
        try:
            return self.toolbox.run(name, args), False
        except ToolError as e:
            return str(e), True
        except TypeError as e:
            return f"Bad arguments for {name}: {e}", True
        except Exception as e:  # anything else from the PC side goes back to Claude to handle
            return f"{type(e).__name__}: {e}", True
