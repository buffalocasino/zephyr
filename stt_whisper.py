#!/usr/bin/env python3
"""Server-side STT using faster-whisper. Converts WebM/Opus to 16kHz mono WAV, then transcribes."""

import subprocess
import sys
import os
import tempfile

def run_ffmpeg(input_path: str, output_path: str) -> bool:
    """Convert any audio to 16kHz mono WAV via ffmpeg. Returns True on success."""
    cmd = [
        "ffmpeg", "-y",
        "-i", input_path,
        "-ac", "1",
        "-ar", "16000",
        "-map", "0:a:0?",
        "-hide_banner", "-loglevel", "error",
        output_path,
    ]
    try:
        result = subprocess.run(cmd, capture_output=True, text=True, timeout=60)
        if result.returncode != 0:
            print(f"FFmpeg error: {result.stderr}", file=sys.stderr)
            return False
        return True
    except subprocess.TimeoutExpired:
        print("FFmpeg timed out", file=sys.stderr)
        return False

def transcribe(wav_path: str) -> str:
    """Run faster-whisper on a 16kHz mono WAV file. Returns transcript text."""
    from faster_whisper import WhisperModel
    model = WhisperModel("base", device="cpu", compute_type="int8")
    segments, _ = model.transcribe(wav_path, language="en", beam_size=5)
    return "".join(seg.text for seg in segments).strip()

if __name__ == "__main__":
    if len(sys.argv) < 2:
        print("Usage: python stt_whisper.py <audio_file>", file=sys.stderr)
        sys.exit(1)

    input_file = sys.argv[1]

    with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as tmp_wav:
        tmp_wav_path = tmp_wav.name

    try:
        if not run_ffmpeg(input_file, tmp_wav_path):
            print("FFmpeg conversion failed", file=sys.stderr)
            sys.exit(1)

        transcript = transcribe(tmp_wav_path)
        print(transcript if transcript else "")

    finally:
        try:
            os.unlink(tmp_wav_path)
        except OSError:
            pass
        try:
            os.unlink(input_file)
        except OSError:
            pass