# J.A.R.V.I.S.

A voice assistant for your PC that runs on Claude. You talk, it answers out
loud, it remembers what you've told it between runs, and it can do things on
your computer.

## What it can do

- **Talk.** It listens for the wake word "Jarvis" ("Jarvis, what's the weather
  tomorrow?") and answers out loud. After it replies, it keeps listening for 20
  seconds, so follow-ups don't need the wake word. Say "that's all" to stop
  that, or "goodbye Jarvis" to shut it down.
- **Remember.** Memory works in two layers:
  - *Facts.* When you tell it something that will still matter later (your
    name, people in your life, school, projects, preferences), it saves the
    fact to `~/.jarvis/memories.json`. Every session starts with these loaded.
  - *The whole conversation.* Every turn is saved to `~/.jarvis/history.json`,
    and the conversation picks up where it left off after a restart. When the
    conversation gets very long, Claude summarizes the older parts on the
    server (compaction), so the conversation never gets too big for Claude's
    context.
- **Act on your PC:**
  - run commands (PowerShell on Windows)
  - open apps, websites, files and folders
  - read, write and list files
  - check CPU, memory, disk and battery
  - take a screenshot and look at your screen
  - type text and press keys, including media keys (volume, play/pause, next track)
  - search the web for anything current
- **Ask first.** Running commands, writing files, typing and key combos all
  need a "yes" from you, by voice or keyboard. Volume and media keys don't ask.

## Setup (Windows)

1. Install [Python 3.10+](https://www.python.org/downloads/) and tick
   "Add python.exe to PATH" during install.
2. Get a Claude API key at [console.anthropic.com](https://console.anthropic.com)
   (API usage is billed separately from a Claude.ai subscription, so you'll
   need to add some credit).
3. Double-click `start_jarvis.bat` once. It creates `.venv`, installs
   everything, then stops because there's no key yet.
4. Open `%USERPROFILE%\.jarvis\config.json`, paste the key into `"api_key"`,
   save, and double-click `start_jarvis.bat` again.

You can set the `ANTHROPIC_API_KEY` environment variable instead of putting
the key in the config file.

## Setup (macOS / Linux)

```bash
cd jarvis
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt     # Linux may first need: sudo apt install portaudio19-dev espeak
export ANTHROPIC_API_KEY=sk-ant-...
python main.py
```

## Options

```
python main.py --text               type instead of talking (good for testing)
python main.py --mute               print replies without speaking them
python main.py --stt whisper        recognize speech offline (pip install faster-whisper)
python main.py --effort low         faster, lighter replies (default: medium)
python main.py --new-conversation   start a fresh conversation; saved facts stay
python main.py --auto-approve       never ask before acting (careful)
```

All settings live in `~/.jarvis/config.json`:

| Setting | What it does |
| --- | --- |
| `model` | Claude model, default `claude-opus-5-5`. `claude-sonnet-5-5` or `claude-haiku-5-5` are cheaper and faster. |
| `effort` | How hard Claude thinks before replying: `low` / `medium` / `high`. |
| `wake_words` | Words that wake it. Add whatever the recognizer keeps hearing instead of "Jarvis". |
| `follow_up_seconds` | How long it keeps listening after a reply without the wake word. |
| `user_title` | What it calls you ("sir", your name, ...). |
| `confirm_tools` | Which actions ask first. Remove one to stop it asking. |
| `stt_engine` | `google` (free, online, default) or `whisper` (offline). |

In text mode, type `memories` to see everything it has saved. To change what
it knows, just tell it ("forget that, I moved to Ghent"), or edit
`memories.json` directly.

## How it's put together

| File | Role |
| --- | --- |
| `main.py` | Wake-word loop, text mode, permission prompts |
| `brain.py` | Talks to Claude: system prompt, tool loop, history, compaction, refusal fallback |
| `tools.py` | The PC actions and memory tools |
| `memory.py` | Saved facts and the saved conversation |
| `voice.py` | Microphone → text (Google or Whisper); text → speech (Windows SAPI, macOS `say`, pyttsx3) |
| `config.py` | Settings in `~/.jarvis/config.json` |

## Cost and safety notes

- Every reply is a Claude API call. The full conversation goes with each one;
  prompt caching makes the repeated part much cheaper, and compaction keeps it
  bounded. Check usage in the Anthropic console now and then.
- It can run anything you could type in a terminal. Leave confirmations on
  unless you're watching it.
- Your API key, facts and conversation are stored in plain text in
  `~/.jarvis/`. Don't share that folder.
