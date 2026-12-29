"""Offline stereo edit. All positions refer to picture seconds, including the actor speeds."""

import json
from shutil import copyfile
import subprocess as sp
from pathlib import Path

import numpy as np
from scipy import signal, ndimage
from scipy.io import wavfile

ROOT = Path(__file__).resolve().parents[1]
ART = ROOT / "art/sound"
WORK = ROOT / ".render/audio-edit"
PUBLIC = ROOT / "public"
WORK.mkdir(exist_ok=True, parents=True)
RATE = 48000
TIMING = json.loads((ROOT / "opening-cues.json").read_text())
FILES = json.loads((ROOT / "opening-tracks.json").read_text())
CUES = TIMING["cues"]
CAST = json.loads((ROOT / "cinema/abhi-cast.json").read_text())
SELECTED = json.loads((ROOT / "selected-cast.json").read_text())
N = round(TIMING["duration"] * RATE)


def samples(t):
    return round(t * RATE)


def ff(*args):
    return sp.check_output(
        ["ffmpeg", "-nostdin", "-loglevel", "error", "-y", *map(str, args)]
    )


def read(file, channels=2, filters="anull", hz=RATE):
    b = ff("-i", file, "-af", filters, "-ac", channels, "-ar", hz, "-f", "f32le", "-")
    return np.frombuffer(b, "<f4").reshape(-1, channels).copy()


def db(value):
    return np.power(10.0, np.asarray(value) / 20)


def ramp(n, points):
    times, values = zip(*points)
    return np.interp(np.arange(n) / RATE, times, values).astype("f")[:, None]


def fade(x, attack=0.006, release=0.025):
    a, b = min(samples(attack), len(x) // 2), min(samples(release), len(x) // 2)
    if a:
        x[:a] *= np.sin(np.linspace(0, np.pi / 2, a)[:, None]) ** 2
    if b:
        x[-b:] *= np.cos(np.linspace(0, np.pi / 2, b)[:, None]) ** 2
    return x


def stereo():
    return np.zeros((N, 2), "f")


def filt(x, hz, kind="lowpass"):
    return signal.sosfilt(
        signal.butter(2, hz, btype=kind, fs=RATE, output="sos"), x, axis=0
    ).astype("f")


def insert(bus, at, clip):
    start = samples(at)
    n = min(len(clip), len(bus) - start)
    if n > 0:
        bus[start : start + n] += clip[:n]


def room(mono, decay, gain, seed):
    # Decorrelated early wall reflections, then a diffuse high-damped tail.
    rng = np.random.default_rng(seed)
    t = np.arange(samples(decay)) / RATE
    wet = stereo()
    for i in range(2):
        ir = (
            rng.standard_normal(len(t))
            * np.exp(-6.91 * t / decay)
            * np.clip((t - 0.04) / 0.07, 0, 1)
        )
        ir = filt(ir, 3200)
        ir *= 0.74 / np.linalg.norm(ir)
        for j, dt in enumerate([0.022, 0.033, 0.049, 0.067, 0.098]):
            ir[samples(dt + rng.uniform(-0.004, 0.004))] += [
                0.41,
                0.33,
                -0.27,
                0.21,
                0.11,
            ][j]
        wet[:, i] = signal.oaconvolve(mono[:, 0], ir)[:N]
    return db(gain) * filt(filt(wet, 6400), 160, "highpass")


layers = {f.stem: read(f) for f in (ART / "layers").glob("*.flac")}


def cut(name, first, last, speed=1):
    clip = layers[name][samples(first) : samples(last)].copy()
    if speed != 1:
        clip = signal.resample(clip, round(len(clip) / speed), axis=0)
    return clip


def backgrounds():
    music, place, action = stereo(), stereo(), stereo()
    # All numbers here are in source seconds. A break before the vow lets
    # the hand landing on Abhimanyu's shoulder carry the scene.
    take = layers["score"].copy()
    take *= db(
        ramp(
            len(take),
            [
                (0, 14),
                (5, 12),
                (8, 14),
                (13, 16),
                (14.75, 14),
                (15, -2),
                (16.8, -4),
                (18.9, -4),
                (19.6, 5),
                (20.6, 2),
                (21.25, -7),
                (22.16, -11),
                (22.45, -9),
                (24, 2),
                (27.9, 2),
                (28.55, -3),
                (29.42, -1),
                (30, 0.5),
                (32, 7),
                (35.8, 12),
                (38, 10),
                (44, 15),
                (48.8, 13),
                (49.6, -1),
                (50.78, -5),
                (52.5, 1),
                (53.25, -8),
                (53.7, -6),
                (54.18, -5),
                (54.65, -4),
                (58, 0),
            ],
        )
    )
    insert(music, 0, fade(take[: samples(41)].copy(), 0.6, 2))
    insert(music, 46.63, fade(take[samples(42.95) :].copy(), 0.5, 0.8))

    def event(
        bus,
        at,
        name,
        start,
        end,
        gain,
        pan=0,
        speed=1,
        attack=0.01,
        release=0.08,
        lp=None,
    ):
        clip = cut(name, start, end, speed)
        if lp:
            clip = filt(clip, lp)
        clip *= db(gain) * np.sqrt([1 - pan, 1 + pan])
        insert(bus, at, fade(clip, attack, release))

    # Oil lamp, open stone court, a hand clenching the throne, a robe turning.
    event(place, 0, "palace", 0.25, 16.8, 21, attack=0.25, release=2)
    event(action, 0, "foley", 0.47, 3.35, 15, 0.34, attack=0.08, release=1.28)
    event(action, 1.54, "foley", 13, 14.34, 13, -0.48, 0.86, 0.17, 0.52)
    event(action, 4.12, "foley", 3.45, 4.39, -13, 0.22, 0.76, 0.005, 0.19, 6300)
    event(action, 4.31, "foley", 5.01, 5.94, 4, 0.21, 0.83, 0.04, 0.12)
    event(action, 5.65, "foley", 12.39, 13.6, 11, 0.18, 0.94, 0.12, 0.24)
    event(action, 10.19, "foley", 13.01, 14.58, 9, -0.27, 0.83, 0.22, 0.38)
    event(place, 23.98, "palace", 10.7, 16.35, 22, attack=0.89, release=1.25)
    # Ranks approach. The elephant's foreground foot plants at 20.38.
    event(place, 13.72, "field", 7.56, 19.14, 14.8, attack=1.8, release=0.64)
    event(action, 15.21, "charge", 1.18, 2.16, -8, -0.41, 0.71, 0.06, 0.18, 2800)
    event(action, 16.73, "foley", 9.48, 10.62, -13, 0.55, 0.81, 0.015, 0.27, 3570)
    event(action, 18.21, "foley", 11.1, 12.43, -15, -0.44, 0.72, 0.012, 0.27, 2600)
    event(action, 18.78, "charge", 0.58, 2.12, -13, -0.25, 1.01, 0.018, 0.13)
    event(action, 20.12, "charge", 2.10, 3.83, -2.5, 0.06, 0.88, 0.018, 0.19)
    event(action, 21.19, "foley", 3.41, 4.56, -11, 0.37, 0.81, 0.026, 0.29)
    event(action, 21.74, "foley", 11.12, 12.34, -12, -0.58, 1, 0.01, 0.14)
    event(action, 22.37, "field", 11.90, 14.23, 12, -0.28, 1.08, 0.19, 0.42)
    # The return to the court cuts off the march. A quieter field under the
    # son keeps the two speakers distinct from Sanjaya's narration.
    event(place, 27.97, "field", 0.31, 7.73, 23, attack=1.3, release=1.54, lp=6300)
    event(place, 31.88, "field", 0.93, 10.56, 18, 0.17, 0.84, 1.35, 1.72, 3900)
    event(place, 38.65, "field", 1.33, 8.76, 19, -0.2, 0.85, 1.2, 1.6, 3800)
    event(place, 43.96, "field", 0.51, 14.31, 16, attack=2, release=1.42, lp=5300)
    event(action, 28.34, "foley", 5.02, 6, 12, 0.12, 0.75, 0.04, 0.21)
    event(action, 28.71, "foley", 13, 15.39, 16, -0.33, 0.87, 0.21, 0.37)
    event(action, 30.34, "charge", 5.88, 6.82, -3, 0.54, 0.88, 0.07, 0.22)
    event(action, 32.27, "foley", 12.35, 14.7, 9, 0.47, 0.81, 0.12, 0.57)
    event(action, 36.72, "charge", 5.2, 5.9, -9, 0.65, 0.71, 0.03, 0.14, 2600)
    event(action, 37.09, "foley", 14, 15.47, 15, 0.26, 0.78, 0.13, 0.32)
    event(action, 43.48, "foley", 12.35, 14.78, 12, -0.49, 0.85, 0.18, 0.55)
    event(action, 45.55, "foley", 15.87, 16.25, -2, -0.11, 0.82, 0.01, 0.11, 5100)
    event(action, 45.66, "foley", 5.19, 5.91, 6, 0.08, 0.67, 0.05, 0.2)
    event(action, 47.43, "foley", 13.89, 15.38, 12, -0.22, 0.8, 0.21, 0.39)
    event(action, 49.11, "foley", 3.89, 4.57, -2, 0.39, 0.88, 0.025, 0.18)
    event(action, 51.06, "foley", 18.58, 19.99, 1, -0.31, 0.85, 0.028, 0.24)
    event(action, 51.48, "charge", 6.04, 7.4, -1, 0.42, 1.03, 0.009, 0.13)
    # Wheel cut and acceleration. Shields part around the chariot.
    event(action, 53.08, "charge", 7.41, 13.99, -1.5, 0, 1.03, 0.13, 0.74)
    event(action, 54.69, "foley", 11.18, 12.3, -14, -0.66, 0.81, 0.005, 0.25, 4600)
    event(action, 55.19, "foley", 9.47, 10.71, -15, 0.76, 0.88, 0.011, 0.29, 4300)
    event(action, 57.74, "combat", 4, 5.82, -6, 0, 0.74, 0.009, 0.44)
    event(place, 56.31, "palace", 6.96, 11.6, 14, attack=1.55, release=1.52)
    # Shared gain rides under both casts, so the audition has the same bed.
    duck = np.ones((N, 1), "f")
    for cue in CUES:
        start, end = cue["start"], cue["end"]
        p = max(0, samples(start - 0.135))
        q = min(N, samples(end + 0.29))
        duck[p:q, 0] = np.minimum(
            duck[p:q, 0],
            np.interp(
                np.arange(p, q) / RATE,
                [start - 0.135, start + 0.025, end - 0.046, end + 0.29],
                [1, 0.67, 0.67, 1],
            ),
        )
    return filt(music * duck + place * np.sqrt(duck) + action * duck, 35, "highpass")


def alternate(name, shot):
    file = ART / f"{name}-{shot}.wav"
    take = CAST[name]
    # Edited takes already have the cue timing and pitch baked in.
    # Aayan has a cleaned-up व्यूह onset and a shorter हूँ.
    if shot in take.get("edits", {}):
        return read(ART / take["edits"][shot], 1)
    # Each row gives destination offset, source in, source out and final pace.
    # Make room for breaths between phrases. Keep the same timbre across all lines.
    timed = np.zeros((samples(7), 1), "f")
    lift = take.get("lift", 1)
    adjust = f"asetrate={round(22050 * lift)},aresample=22050," if lift != 1 else ""
    for pos, a, b, pace in take[shot]:
        x = read(
            file,
            1,
            f"atrim=start={a}:end={b},asetpts=PTS-STARTPTS,{adjust}atempo={pace / lift}",
        )
        insert(timed, pos, fade(x, 0.003, 0.012))
    return timed


def aayan_eq(x):
    # Tame the heavy low end of the conversational take without delaying
    # consonants or changing the dry mouth-animation reference.
    def band(hz, kind):
        sos = signal.butter(2, hz, btype=kind, fs=RATE, output="sos")
        return signal.sosfiltfilt(sos, x, axis=0)

    return (
        x
        + (db(-4.2) - 1) * band(228, "lowpass")
        + (db(2.15) - 1) * band(2100, "highpass")
    ).astype("f")


def dialogue(name):
    halls = np.zeros((N, 1), "f")
    field = np.zeros_like(halls)
    for i, cue in enumerate(CUES):
        actor = cue["role"]
        if name != "vipul" and actor == "Abhimanyu":
            x = alternate(name, cue["shot"])
            # Keep a dry take for mouth animation, free from score and cloth sounds.
            wavfile.write(
                WORK / (name + "-" + cue["shot"] + ".wav"),
                RATE,
                x[: samples(cue["end"] - cue["start"])],
            )
        else:
            pace = {"Dhritarashtra": 1.1664, "Sanjaya": 1.08, "Abhimanyu": 1}[actor]
            x = read(PUBLIC / "opening" / FILES[i], 1, "atempo=" + str(pace))
        if name == "aayan" and actor == "Abhimanyu":
            x = aayan_eq(x)
        dur = samples(cue["end"] - cue["start"])
        x = fade(x[:dur], 0.002, 0.01)
        x = filt(x, 68, "highpass")
        # Gently steady close-mic vowels. Match active speech between takes.
        power = ndimage.uniform_filter1d(x[:, 0] ** 2, samples(0.055))
        x *= np.minimum(1, (0.22 / np.sqrt(np.maximum(power, 0.00001))) ** 0.43)[
            :, None
        ]
        active = power > 0.00055
        level = np.sqrt(np.mean(x[active] ** 2))
        target = -18.9 if i != 8 else -19.85
        x *= db(target) / level
        insert(halls if i in (0, 1, 2, 5) else field, cue["start"], x)
    return halls + field + room(halls, 1.95, -15.8, 31) + room(field, 0.49, -24, 67)


def export(path, sound):
    wavfile.write(path, RATE, (np.clip(sound, -1, 1) * 32767).round().astype("<i2"))


def mix():
    bed = backgrounds()
    for actor in CAST:
        x = fade(dialogue(actor) + bed, 0.1, 0.61)
        # Linked stereo lookahead with a common ceiling. No delay in the
        # direct signal, including when auditioning on a paused frame.
        peak = np.max(np.abs(x), axis=1)
        look = ndimage.maximum_filter1d(peak, samples(0.1))
        reduction = ndimage.uniform_filter1d(
            np.minimum(1, 0.81 / np.maximum(look, 0.0001)), samples(0.043)
        )
        x *= reduction[:, None]
        wav = WORK / (actor + ".wav")
        export(wav, x)
        ff(
            "-i",
            wav,
            "-c:a",
            "aac",
            "-b:a",
            "224k",
            "-movflags",
            "+faststart",
            "-t",
            TIMING["duration"],
            PUBLIC / f"prologue-{actor}.m4a",
        )
        print(
            actor,
            "peak",
            round(20 * np.log10(abs(x).max()), 2),
            "RMS",
            round(10 * np.log10(np.mean(x**2)), 2),
        )

    lead = next(
        key for key, entry in CAST.items() if entry["speaker"] == SELECTED["Abhimanyu"]
    )
    copyfile(PUBLIC / f"prologue-{lead}.m4a", PUBLIC / "prologue.m4a")


def combat():
    target = PUBLIC / "combat"
    target.mkdir(exist_ok=True)

    def effect(name, source, a, b, rate, peak, lp=14500):
        clip = filt(cut(source, a, b, rate), lp)
        clip = fade(clip, 0.008, 0.09)
        export(target / (name + ".wav"), clip * (db(peak) / abs(clip).max()))

    # Leave a short preparation on the swing: contact is 190ms into attack.
    effect("swing", "combat", 0.39, 0.88, 1, -10)
    effect("windup", "combat", 9.955, 10.88, 0.69, -16, 7600)
    effect("parry", "combat", 7.108, 8.43, 0.96, -8)
    effect("guard", "foley", 3.96, 4.49, 0.8, -15)
    effect("strike", "combat", 4.004, 4.79, 1.09, -6)
    effect("hit", "combat", 4.006, 4.84, 0.72, -6, 3700)
    effect("roll", "foley", 12.421, 13.23, 1.31, -10, 6400)
    # Keep a quiet, continuous connection to the formation behind combat.
    bed = filt(cut("field", 8.71, 20.86), 3900)
    k = samples(1.4)
    theta = np.linspace(0, np.pi / 2, k)[:, None]
    bed[-k:] = bed[-k:] * np.cos(theta) + bed[:k] * np.sin(theta)
    export(WORK / "ranks.wav", bed[k:] * db(7))
    ff(
        "-i",
        WORK / "ranks.wav",
        "-codec:a",
        "libmp3lame",
        "-b:a",
        "128k",
        target / "ranks.mp3",
    )


if __name__ == "__main__":
    combat()
    mix()
