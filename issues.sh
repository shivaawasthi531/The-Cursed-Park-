#!/usr/bin/env bash
set -e
F="${1:?Usage: bash issues.sh friend_username}"
mk(){ gh issue create --title "$1" --assignee "$2" --body "Files: $3"; }

mk "Project setup + shared events" "@me,$F" "main.ts, shared/, vite.config.ts"
mk "Player movement and input" "@me" "player/controller.ts, core/input.ts, core/game.ts"
mk "Map, hiding, inventory" "@me" "world/map.ts, player/hiding.ts, player/inventory.ts"
mk "Garden puzzle, tunnels, gates" "@me" "puzzles/gardenShed.ts, world/tunnels.ts, world/gates.ts"
mk "UI, save, Crazy + Android" "@me" "ui/, core/save.ts, platform/crazy.ts, platform/android.ts"
mk "Enemy AI" "$F" "enemy/"
mk "Clock and evil hour" "$F" "core/clock.ts"
mk "Pump, control room, mirror puzzles" "$F" "puzzles/pumpHouse.ts, controlRoom.ts, mirrorHouse.ts"
mk "Rides, lighting, sound" "$F" "world/rides.ts, world/lighting.ts, audio/sound.ts"
mk "Poki integration" "$F" "platform/poki.ts"
