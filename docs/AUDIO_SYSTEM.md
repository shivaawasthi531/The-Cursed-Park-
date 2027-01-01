# Audio System

Audio in **The Cursed Park** combines **Howler.js** music/proximity loops (`src/audio/sound.ts`) with real-time **Web Audio API procedural DSP synthesis** (`src/audio/footsteps.ts`).

## Audio Signal-Flow Diagram

```mermaid
flowchart LR
    subgraph MP3["Howler.js MP3 Layers (sound.ts)"]
        BG["backgroundmusic.mp3\nLoop (vol 0.22)"]
        Intense["intense.mp3\nLoop (chase / evil hour, vol 0.38)"]
        Payal["payal.mp3\nAnklet proximity loop\n(4m..46m, boost 2.2x)"]
        Jump["jumpscare.mp3\nOne-shot scare (vol 0.85)"]
    end

    subgraph DSP["Procedural Web Audio DSP"]
        Step["footsteps.ts\n6 heel/toe variants x 3 surfaces\n(grass / stone / wood) + cloth"]
        Gravel["sound.ts gravel step\nFiltered noise burst"]
    end

    Settings["localStorage\ncursedPark.audioSettings.v1\n(volume 0.85, muted false)"] --> Master["Howler.masterGain"]
    MP3 --> Master
    DSP --> Master
    Master --> Out["Speakers / Headphones"]
```

## Music & SFX Configuration (`AUDIO_CONFIG`)

| Key | Value | Purpose |
| --- | ----- | ------- |
| `carouselMaxRange` | `16.0` m | Falloff distance for carousel music state |
| `payalMaxRange` | `46.0` m | Max distance entity anklets (`payal.mp3`) become audible |
| `payalMinRange` | `4.0` m | Distance for peak anklet volume |
| `bgVolume` | `0.22` | Ambient night music base volume |
| `intenseVolume` | `0.38` | Chase / danger layer target volume |
| `payalMaxVolume` | `1.0` | Peak payal loop volume |
| `payalGainBoost` | `2.2` | Perceived loudness multiplier |
| `masterVolume` | `0.85` | Default master gain |

## Procedural Footsteps (`src/audio/footsteps.ts`)

Instead of relying on static looping footstep MP3s, `createFootsteps()` deterministically synthesizes **36 unique AudioBuffers** at `22,050 Hz` (`6` variants × `3` surfaces × heel/toe) plus a `clothBuffer`:

- **Wood** (inside any house): Coupled two-formant `hollowBox()` cavity resonance (`128–150 Hz` + `~312 Hz`), knock transient, and `14%` chance of a stick-slip rotten plank creak.
- **Stone** (main paths `|x| < 2 || |z| < 2`): Punchy low thud (`340–480 Hz`), `55%` heel chip crack (`1800–2700 Hz`), gravel grit bandpass, and crisp air burst.
- **Grass** (park lawn): Low soft thump (`68–94 Hz`) with continuous rustle bandpass (`1400–2000 Hz`).

### Spatialization & Variation
- No consecutive step repeats the previous variant on the same surface.
- Playback rate varies `0.94–1.06×` per step.
- Alternating left/right ear pan combined with relative angle to listener forward vector (`±0.72` stereo width).
- Distance attenuation: `1 / (1 + distance * 0.11)`.
- Soft saturation (`Math.tanh(x * drive) / Math.tanh(drive)`) adds warm analog texture.
- Cloth rustle triggers only on `walk` and `run` (silent when crouching).

## Persistence (`src/audio/sound.ts`)

- `loadAudioSettings()` / `saveAudioSettings({ volume, muted })` persist settings to `localStorage` under `cursedPark.audioSettings.v1` and apply directly to `Howler.volume()` and `Howler.mute()`.
- During fullscreen ending cutscenes, `game.ts` calls `audio.setMuted(true)` and restores `false` after the video ends.
