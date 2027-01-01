# Event Bus Reference

`src/shared/events.ts` implements a tiny, zero-dependency, strongly typed pub/sub event bus used to decouple gameplay subsystems across **The Cursed Park**.

```ts
const map = new Map<keyof Events, ((d: any) => void)[]>();
export const on = <K extends keyof Events>(k: K, f: (d: Events[K]) => void) => {
  map.set(k, [...(map.get(k) ?? []), f]);
};
export const emit = <K extends keyof Events>(k: K, d: Events[K]) => map.get(k)?.forEach(f => f(d));
```

## Producer → Event → Consumer Flowchart

```mermaid
flowchart LR
    subgraph Producers
        Player["player/controller.ts"]
        Hiding["player/hiding.ts"]
        Clock["core/clock.ts"]
        Inv["player/inventory.ts"]
        Puzzles["puzzles/*"]
        Rides["world/rides.ts"]
        Gates["world/gates.ts"]
        Enemy["enemy/brain.ts"]
    end

    Bus(("shared/events.ts\nTyped Bus"))

    subgraph Consumers
        Senses["enemy/senses.ts"]
        Brain["enemy/brain.ts"]
        Game["core/game.ts"]
        DaySys["core/daySystem.ts"]
        Audio["audio/sound.ts"]
        Grade["render/grade.ts"]
        Light["world/lighting.ts"]
        Diary["ui/diary.ts"]
        InvC["player/inventory.ts"]
        MirrorC["puzzles/mirrorHouse.ts"]
        CctvC["puzzles/cctvRoom.ts"]
        CtrlC["puzzles/controlRoom.ts"]
        RidesC["world/rides.ts"]
        GatesC["world/gates.ts"]
        PlayerC["player/controller.ts"]
    end

    Player --> Bus
    Hiding --> Bus
    Clock --> Bus
    Inv --> Bus
    Puzzles --> Bus
    Rides --> Bus
    Gates --> Bus
    Enemy --> Bus

    Bus --> Senses
    Bus --> Brain
    Bus --> Game
    Bus --> DaySys
    Bus --> Audio
    Bus --> Grade
    Bus --> Light
    Bus --> Diary
    Bus --> InvC
    Bus --> MirrorC
    Bus --> CctvC
    Bus --> CtrlC
    Bus --> RidesC
    Bus --> GatesC
    Bus --> PlayerC
```

## Complete Event Catalog

| Event Name | Payload Type | Emitters | Listeners |
| ---------- | ------------ | -------- | --------- |
| `playerNoise` | `{ position: Vec3; loudness: number }` | `player/controller.ts`, `puzzles/pumpHouse.ts`, `puzzles/controlRoom.ts`, `puzzles/mirrorHouse.ts`, `world/gates.ts`, `world/rides.ts` | `enemy/senses.ts`, `enemy/brain.ts` (loudness `>= 1.0`) |
| `playerStep` | `{ position: Vec3; mode: 'crouch' \| 'walk' \| 'run' }` | `player/controller.ts` | Audio/debug listeners |
| `playerHidden` | `{ hidden: boolean }` | `player/hiding.ts` | `enemy/senses.ts` |
| `playerCaught` | `{ enemyId?: string }` | `enemy/brain.ts` | `core/game.ts` |
| `hourChanged` | `{ hour: number }` | `core/clock.ts` | `enemy/senses.ts`, `enemy/brain.ts`, `world/lighting.ts`, `world/rides.ts`, `render/grade.ts`, `audio/sound.ts` |
| `timeUp` | `{}` | `core/clock.ts` | `core/game.ts` |
| `puzzleSolved` | `{ reward: string }` | `puzzles/*` | `player/inventory.ts`, `core/daySystem.ts`, `puzzles/controlRoom.ts` (`tunnel`), `puzzles/mirrorHouse.ts` (`power`), `puzzles/cctvRoom.ts` (`cctvAccess`), `world/rides.ts` (`power`) |
| `itemUsed` | `{ item: string; target?: string }` | `player/inventory.ts` | `world/gates.ts` |
| `waterSplash` | `{ position: Vec3; source: 'player' \| 'entity' }` | Flooded/tunnel interactions | Audio/FX listeners |
| `clueFound` | `{ id: string; text: string }` | `puzzles/gardenShed.ts`, `puzzles/pumpHouse.ts`, `puzzles/cctvRoom.ts`, `world/gates.ts` | `ui/diary.ts`, `player/inventory.ts` (acquires `note`), `core/daySystem.ts` |
| `cctvRoomOpened` | `{ position: Vec3 }` | World/door unlock | Audio/UI listeners |
| `cctvAlert` | `{ cameraIndex: number; active: boolean; position: Vec3 }` | `puzzles/cctvRoom.ts` | `core/game.ts` (calls `realEnemy.brain.alertTo`) |
| `powerBlackout` | `{ duration: number }` | `puzzles/controlRoom.ts` (2 consecutive sparks) | `player/controller.ts` (disables torch for `duration` s) |
| `lightsRestored` | `{}` | `puzzles/controlRoom.ts` (breaker #4 `Park Lights`) | `world/lighting.ts` / park lamp visuals |

## Known `puzzleSolved` Reward Strings

1. `'hammer'` — From **Garden Shed** pot puzzle
2. `'tunnel'` — From **Pump House** valve puzzle (cools Control Room & prevents short circuits)
3. `'power'` — From **Control Room** breaker panel (powers Mirror House & rides)
4. `'cctvAccess'` — From **Mirror House** anomaly mirror (unlocks CCTV Room cabinet & door)
5. `'masterKey'` — From **CCTV Room** keypad cabinet (unlocks main exit gates)

## Design Notes & Caveats

- Because `on()` appends listeners to an array without returning an unsubscribe handle, long-lived listeners should only register once during initialization.
- Unit tests pass custom callbacks (e.g., `emitNoise`, `emitSolved`, `emitHourChanged`, `subscribeToEvents: false`) to isolate tests from the global bus.
