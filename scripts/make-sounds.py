"""Builds everything in assets/sounds from the six base recordings in scripts/sounds.

The alerts are MP3 because each one is stored twice in the Android app: once for
playing in the app, once for notifications. The ticks stay WAV: they are tiny, and
MP3 would add a short delay in front of them.

Run from the project root (needs numpy and lameenc): python scripts/make-sounds.py
"""
import wave
from pathlib import Path

import lameenc
import numpy as np

SOURCES = Path('scripts/sounds')
SOUNDS = Path('assets/sounds')
RATE = 22050
ROUNDS = 4
ROUND_SECONDS = 3
PEAK = 0.9


def save_wav(name, samples, peak):
    data = samples / np.abs(samples).max() * peak * 32767
    with wave.open(str(SOUNDS / f'{name}.wav'), 'wb') as out:
        out.setparams((1, 2, RATE, 0, 'NONE', 'not compressed'))
        out.writeframes(data.astype('<i2').tobytes())


def save_mp3(name, samples, rate, kbps):
    encoder = lameenc.Encoder()
    encoder.set_channels(1)
    encoder.set_in_sample_rate(rate)
    encoder.set_bit_rate(kbps)
    encoder.set_quality(2)
    encoder.silence()
    data = encoder.encode(samples.astype('<i2').tobytes()) + encoder.flush()
    (SOUNDS / f'{name}.mp3').write_bytes(data)


def load(path):
    with wave.open(str(path)) as source:
        assert source.getframerate() == RATE * 2 and source.getnchannels() == 1
        return np.frombuffer(source.readframes(-1), '<i2').astype(float)


def half_rate(data):
    data = data[: len(data) // 2 * 2]
    spectrum = np.fft.rfft(data)
    return np.fft.irfft(spectrum[: len(data) // 4 + 1], len(data) // 2)


def tick(frequency):
    t = np.arange(int(RATE * 0.09)) / RATE
    tone = np.sin(2 * np.pi * frequency * t) + 0.25 * np.sin(4 * np.pi * frequency * t)
    fade_in = np.minimum(1, t / 0.002)
    fade_out = np.minimum(1, (t[-1] - t) / 0.01)
    return tone * np.exp(-t * 55) * fade_in * fade_out


for sound in ('chime', 'pulse', 'zen', 'bell', 'marimba', 'dawn'):
    base = load(SOURCES / f'{sound}.wav')
    save_mp3(sound, base, RATE * 2, 96)
    once = half_rate(base)
    ring = np.zeros(RATE * ROUND_SECONDS)
    ring[: len(once)] = once
    full = np.tile(ring, ROUNDS)
    save_mp3(f'{sound}_long', full / np.abs(full).max() * PEAK * 32767, RATE, 64)

save_wav('tick', tick(880), 0.6)
save_wav('tick_high', tick(1320), 0.75)
