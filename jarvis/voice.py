"""Ears and mouth: speech-to-text from the microphone, text-to-speech out."""

import re
import subprocess
import sys

IS_WINDOWS = sys.platform.startswith("win")
IS_MAC = sys.platform == "darwin"


def _for_speech(text: str) -> str:
    # Claude is told not to use markdown, but strip any that slips through.
    text = re.sub(r"```.*?```", " (code omitted) ", text, flags=re.S)
    text = re.sub(r"https?://\S+", "a link", text)
    text = re.sub(r"[*_#`>|]", "", text)
    return re.sub(r"\s+", " ", text).strip()


class Speaker:
    def __init__(self, rate: int = 185, muted: bool = False):
        self.muted = muted
        self.rate = rate
        self._sapi = None
        self._engine = None
        if muted:
            return
        if IS_WINDOWS:
            try:
                import comtypes.client

                self._sapi = comtypes.client.CreateObject("SAPI.SpVoice")
                # SAPI rate is -10..10; 185 wpm is roughly +1
                self._sapi.Rate = max(-10, min(10, round((rate - 170) / 15)))
                return
            except Exception:
                pass
        if not IS_MAC:
            try:
                import pyttsx3

                self._engine = pyttsx3.init()
                self._engine.setProperty("rate", rate)
            except Exception as e:
                print(f"(text-to-speech unavailable: {e}; replies will be printed only)")
                self.muted = True

    def say(self, text: str) -> None:
        print(f"\nJARVIS: {text}\n")
        if self.muted or not text:
            return
        spoken = _for_speech(text)
        try:
            if self._sapi is not None:
                self._sapi.Speak(spoken)
            elif IS_MAC:
                subprocess.run(["say", "-r", str(self.rate), spoken])
            elif self._engine is not None:
                self._engine.say(spoken)
                self._engine.runAndWait()
        except Exception as e:
            print(f"(couldn't speak: {e})")


class Listener:
    def __init__(self, engine: str = "google", whisper_model: str = "base.en"):
        try:
            import speech_recognition as sr
        except ImportError as e:
            raise SystemExit("Voice input needs: pip install SpeechRecognition pyaudio  (or run with --text)") from e
        self.sr = sr
        self.recognizer = sr.Recognizer()
        self.recognizer.dynamic_energy_threshold = True
        self.recognizer.pause_threshold = 0.9  # seconds of silence that end a phrase
        self.engine = engine
        self._whisper = None
        if engine == "whisper":
            try:
                from faster_whisper import WhisperModel
            except ImportError as e:
                raise SystemExit("Local speech recognition needs: pip install faster-whisper") from e
            print(f"Loading Whisper model '{whisper_model}' (first run downloads it)...")
            self._whisper = WhisperModel(whisper_model, device="auto", compute_type="int8")
        try:
            self.mic = sr.Microphone()
        except Exception as e:
            raise SystemExit(f"No microphone found ({e}). Plug one in, or run with --text.") from e
        with self.mic as source:
            print("Calibrating for background noise, stay quiet for a second...")
            self.recognizer.adjust_for_ambient_noise(source, duration=1.2)

    def listen(self, timeout: float | None = None, phrase_limit: float = 25) -> str | None:
        """Block until a phrase is heard; return its text, or None on silence/garbage."""
        try:
            with self.mic as source:
                audio = self.recognizer.listen(source, timeout=timeout, phrase_time_limit=phrase_limit)
        except self.sr.WaitTimeoutError:
            return None
        return self._transcribe(audio)

    def _transcribe(self, audio) -> str | None:
        if self._whisper is not None:
            import numpy as np

            raw = audio.get_raw_data(convert_rate=16000, convert_width=2)
            samples = np.frombuffer(raw, dtype=np.int16).astype(np.float32) / 32768.0
            segments, _ = self._whisper.transcribe(samples, language="en", vad_filter=True)
            text = " ".join(s.text for s in segments).strip()
            return text or None
        try:
            return self.recognizer.recognize_google(audio)
        except self.sr.UnknownValueError:
            return None
        except self.sr.RequestError as e:
            print(f"(speech service unreachable: {e})")
            return None
