# Master Puzzle Progression Flowchart

Every escape run in **The Cursed Park** weaves together **5 house puzzles**, **2 clue notes**, **4 optional diary pages**, and **2 gate actions** before `4:00 a.m.`.

## Complete Escape Dependency Graph

```mermaid
flowchart TD
    Spawn["Spawn (0, 9)\nStarts with: torch"]

    subgraph TrackA["Track A: Break Gate Planks"]
        Note1["Bench Note 1/2\n(3, 10.2) — Pots #1 & #3"]
        Note2["Mirror House Scrap 2/2\n(-38.5, 33.8) — Pots #2 & #4"]
        Shed["Garden Shed (-32, -26)\nRotate 4 symbol pots #1–#4"]
        Hammer["Reward: 'hammer'"]
        Note1 -. "clue" .-> Shed
        Note2 -. "clue" .-> Shed
        Shed --> Hammer
    end

    subgraph TrackB["Track B: Unlock Master Key"]
        Pump["Pump House (34, -34)\n4 Valves: lowest PSI -> highest\n(20s decay, avoid purple bypass)"]
        TunnelR["Reward: 'tunnel'\n(Cools Control Room)"]
        Control["Control Room (32, 30)\n5 Breakers in diagram order\n(Mirror Wing waits 4s if uncooled)"]
        PowerR["Reward: 'power'\n(Powers Mirror House & Rides)"]
        Mirror["Mirror House (-36, 32)\nTouch anomalous reflection\n(swaps every 15s, bluff decoys)"]
        CctvAccess["Reward: 'cctvAccess'\n(Unlocks CCTV Room & cabinet)"]
        CctvTV["CCTV Room (-14, -48)\nSwitch live TV to Cam 4\nLog 3-digit code"]
        CctvCab["Open Key Cabinet"]
        MasterKey["Reward: 'masterKey'"]

        Pump --> TunnelR
        TunnelR -. "prevents sparks" .-> Control
        Control --> PowerR
        PowerR --> Mirror
        Mirror --> CctvAccess
        CctvAccess --> CctvTV
        CctvTV --> CctvCab
        CctvCab --> MasterKey
    end

    subgraph Optional["Secret Ending Track (Optional)"]
        Diary["Collect all 4 Diary Pages\n(randomized across 6 spots)"]
    end

    subgraph Escape["Main Exit Gates (z = ±70)"]
        Planks["Smash wooden planks\n(loudness: 1.35)"]
        Unlock["Unlock rusty lock\n(consumes masterKey)"]
        Push["Push hinged gate open"]
        NormalEnd["Success.mp4\n(Standard Ending)"]
        SecretEnd["Hidden.mp4\n(Secret Ending + hardMode=true)"]
    end

    Spawn --> Note1
    Spawn --> Note2
    Spawn --> Pump
    Spawn --> Control
    Spawn --> Diary

    Hammer --> Planks
    MasterKey --> Unlock
    Planks --> Push
    Unlock --> Push
    Push --> CheckDiary{"data.pages.length == 4?"}
    Diary -.-> CheckDiary
    CheckDiary -- "No" --> NormalEnd
    CheckDiary -- "Yes" --> SecretEnd
```

## Critical Path Summary

| Step | Location (House Index) | Coordinates | Action | Reward / Unlock |
| ---- | ---------------------- | ----------- | ------ | --------------- |
| 1 | Spawn Bench & Mirror House | `(3, 10.2)` & `(-38.5, 33.8)` | Collect split clue notes | Shows pot symbols #1–#4 |
| 2 | Garden Shed (`houses[0]`) | `(-32, -26)` | Match 4 rotating symbol pots | `'hammer'` |
| 3 | Pump House (`houses[1]`) | `(34, -34)` | Turn Red/Amber/Blue/Green valves low→high PSI | `'tunnel'` (cools Control Room) |
| 4 | Control Room (`houses[2]`) | `(32, 30)` | Flip 5 breakers per wiring diagram | `'power'` (+ `lightsRestored`) |
| 5 | Mirror House (`houses[3]`) | `(-36, 32)` | Find inverted-motion/tarnished-frame mirror | `'cctvAccess'` |
| 6 | CCTV Room (`houses[4]`) | `(-14, -48)` | Cycle TV to `CAM 4: CODE WALL`, log 3-digit code, open cabinet | `'masterKey'` |
| 7 | North or South Gate | `(0, ±70)` | Break boards (`hammer`) + unlock lock (`masterKey`) + push open | Escape Ending |

## Risk & Noise Feedback Loop

Wrong actions across puzzles deliberately alert the enemy via `playerNoise` (or `cctvAlert`):
- **Pump House** wrong valve: `1.25` loudness; purple bypass trap: `1.35` loudness.
- **Control Room** breaker spark: `1.35` loudness (2 consecutive sparks emit `powerBlackout` for `5s`).
- **Mirror House** 1st wrong mirror: `0.4`; 2nd+ wrong mirror: `1.4` loudness.
- **CCTV Monitor** watching feed: emits `cctvAlert` and flashes `"She is coming to check — Hide!!"`.
- **Gate Planks** breaking boards: `1.35` loudness.
