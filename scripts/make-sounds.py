"""Builds the countdown ticks and the long finish alerts from the six base sounds.

Run from the project root (needs numpy): python scripts/make-sounds.py
"""
import wave
from pathlib import Path

import numpy as np

SOUNDS = Path('assets/sounds')
RATE = 22050
ROUNDS = 4
ROUND_SECONDS = 3
PEAK = 0.9


def save(name, samples, peak):
    data = samples / np.abs(samples).max() * peak * 32767
    with wave.open(str(SOUNDS / f'{name}.wav'), 'wb') as out:
        out.setparams((1, 2, RATE, 0, 'NONE', 'not compressed'))
        out.writeframes(data.astype('<i2').tobytes())


def load_half_rate(path):
    with wave.open(str(path)) as source:
        assert source.getframerate() == RATE * 2 and source.getnchannels() == 1
        data = np.frombuffer(source.readframes(-1), '<i2').astype(float)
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
    once = load_half_rate(SOUNDS / f'{sound}.wav')
    ring = np.zeros(RATE * ROUND_SECONDS)
    ring[: len(once)] = once
    save(f'{sound}_long', np.tile(ring, ROUNDS), PEAK)

save('tick', tick(880), 0.6)
save('tick_high', tick(1320), 0.75)
