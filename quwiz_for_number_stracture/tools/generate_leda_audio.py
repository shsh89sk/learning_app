#!/usr/bin/env python3
"""Batch-generate Leda Hebrew clips for the decimal structure quiz.

Usage:
  python tools/generate_leda_audio.py
  python tools/generate_leda_audio.py --limit 1
"""

from __future__ import annotations

import argparse
import base64
import hashlib
import json
import os
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
LESSON_PATH = ROOT / "data" / "decimal.json"
MANIFEST_PATH = ROOT / "audio" / "manifest.json"
AUDIO_DIR = ROOT / "audio" / "leda"
MODEL = "gemini-3.8-flash-tts"
VOICE = "Leda"
API_URL = (
    "https://generativelanguage.googleapis.com/v1beta/models/"
    + MODEL
    + ":generateContent"
)
WELCOME_LINES = {
    "welcome-stav": "שָׁלוֹם סְתָיו! בּוֹאִי נִתְרַגֵּל מִבְנֶה עֶשְׂרוֹנִי.",
    "welcome-tomer": "שָׁלוֹם תֹּמֶר! בּוֹא נִתְרַגֵּל מִבְנֶה עֶשְׂרוֹנִי.",
    "welcome-girl": "שָׁלוֹם! בּוֹאִי נִתְרַגֵּל מִבְנֶה עֶשְׂרוֹנִי.",
    "welcome-boy": "שָׁלוֹם! בּוֹא נִתְרַגֵּל מִבְנֶה עֶשְׂרוֹנִי.",
}


def text_hash(text: str) -> str:
    return hashlib.sha256(text.encode("utf-8")).hexdigest()[:16]


def walk_speech_items(node, found):
    if isinstance(node, dict):
        if "id" in node and "speechText" in node:
            found.append({"id": node["id"], "speechText": node["speechText"]})
        for value in node.values():
            walk_speech_items(value, found)
    elif isinstance(node, list):
        for item in node:
            walk_speech_items(item, found)


def collect_lines():
    lesson = json.loads(LESSON_PATH.read_text(encoding="utf-8"))
    found = []
    walk_speech_items(lesson, found)
    unique = {}
    for item in found:
        unique[item["id"]] = item["speechText"]
    unique.update(WELCOME_LINES)
    return unique


def load_manifest():
    if MANIFEST_PATH.exists():
        return json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
    return {"voice": VOICE, "model": MODEL, "clips": {}}


def save_manifest(manifest):
    MANIFEST_PATH.parent.mkdir(parents=True, exist_ok=True)
    MANIFEST_PATH.write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")


def http_error_detail(err: urllib.error.HTTPError) -> str:
    try:
        body = err.read().decode("utf-8", errors="replace").strip()
    except Exception:
        body = ""
    if len(body) > 800:
        body = body[:800] + "..."
    return body or err.reason


def looks_like_wav(audio: bytes) -> bool:
    return len(audio) >= 12 and audio[:4] == b"RIFF" and audio[8:12] == b"WAVE"


def synthesize(api_key: str, speech_text: str) -> bytes:
    payload = {
        "contents": [
            {
                "role": "user",
                "parts": [
                    {
                        "text": speech_text,
                        "speechMetadata": {"style": "warm, clear, speaking slowly"},
                    }
                ],
            }
        ],
        "generationConfig": {
            "responseModalities": ["AUDIO"],
            "speechConfig": {"voiceConfig": {"voice": VOICE}},
        },
    }
    req = urllib.request.Request(
        API_URL,
        data=json.dumps(payload).encode("utf-8"),
        headers={
            "Content-Type": "application/json",
            "x-goog-api-key": api_key,
        },
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=120) as response:
        body = json.loads(response.read().decode("utf-8"))
    try:
        parts = body["candidates"][0]["content"]["parts"]
        inline = parts[0].get("inlineData") or parts[0].get("inline_data")
        audio = base64.b64decode(inline["data"])
    except (KeyError, IndexError, TypeError) as err:
        raise RuntimeError("Unexpected TTS response shape: " + json.dumps(body)[:800]) from err
    if not looks_like_wav(audio):
        raise RuntimeError("TTS response was not a WAV file")
    return audio


def parse_args():
    parser = argparse.ArgumentParser(description="Generate Leda Hebrew clips")
    parser.add_argument("--limit", type=int, default=0, help="Generate at most N missing clips")
    parser.add_argument("--only", default="", help="Generate only this clip id")
    return parser.parse_args()


def main():
    args = parse_args()
    api_key = os.environ.get("GEMINI_API_KEY", "").strip()
    if not api_key:
        print("GEMINI_API_KEY is missing. The app can still run with the phone Hebrew voice.")
        print("Set the key on this PC, then run this script again to create Leda clips.")
        return 1

    AUDIO_DIR.mkdir(parents=True, exist_ok=True)
    lines = collect_lines()
    if args.only:
        if args.only not in lines:
            print("Unknown clip id:", args.only)
            return 1
        lines = {args.only: lines[args.only]}

    manifest = load_manifest()
    manifest["voice"] = VOICE
    manifest["model"] = MODEL
    clips = manifest.setdefault("clips", {})

    created = 0
    skipped = 0
    for clip_id, speech_text in lines.items():
        digest = text_hash(speech_text)
        filename = clip_id + ".wav"
        relative = "audio/leda/" + filename
        existing = clips.get(clip_id)
        target = AUDIO_DIR / filename
        if existing and existing.get("hash") == digest and target.exists():
            skipped += 1
            continue
        if args.limit and created >= args.limit:
            break

        print("Generating", clip_id)
        last_error = ""
        for attempt in range(4):
            try:
                audio = synthesize(api_key, speech_text)
                target.write_bytes(audio)
                clips[clip_id] = {
                    "file": relative,
                    "hash": digest,
                    "speechText": speech_text,
                    "voice": VOICE,
                }
                save_manifest(manifest)
                created += 1
                time.sleep(6.5)
                break
            except urllib.error.HTTPError as err:
                last_error = "HTTP " + str(err.code) + ": " + http_error_detail(err)
                wait = 8 * (attempt + 1)
                print(last_error, "for", clip_id, "- retry in", wait, "s")
                time.sleep(wait)
            except Exception as err:
                last_error = str(err)
                wait = 8 * (attempt + 1)
                print("Error for", clip_id, ":", last_error, "- retry in", wait, "s")
                time.sleep(wait)
        else:
            print("Failed:", clip_id)
            if last_error:
                print(last_error)
            return 1

    print("Done. created:", created, "skipped:", skipped, "total:", len(lines))
    return 0


if __name__ == "__main__":
    sys.exit(main())
