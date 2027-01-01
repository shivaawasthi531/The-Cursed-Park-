# Audio Mix and Settings

`src/audio/sound.ts` creates the Howler music and effect tracks. Persisted
master settings use the `cursedPark.audioSettings.v1` local-storage key and
contain a volume value from 0 to 1 plus a muted flag. Invalid or unavailable
settings fall back to the configured default master volume and unmuted state.

The master volume and mute state are applied through Howler. Individual layers
then use their own targets: ambient music is reduced during a chase while the
intense layer fades in; enemy-proximity audio has a separate distance curve.
Changing master settings does not replace these per-layer levels.

Browsers may defer audio until a user gesture. The audio module starts its
loops on the first pointer or keyboard interaction; explicit scare effects can
also request startup before playback.

Audio preference persistence currently uses browser `localStorage` directly,
separate from the platform storage adapter used by profile data. Keep that
distinction in mind when changing storage behavior or testing browser privacy
settings.
