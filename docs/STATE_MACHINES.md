# Master State Machines

This document consolidates the core finite state machines governing **The Cursed Park**.

## 1. Overall Application Lifecycle

```mermaid
stateDiagram-v2
    [*] --> Loading: createLoading()
    Loading --> HomeScreen: Assets & Rapier ready
    HomeScreen --> IntroVideo: Click Play
    IntroVideo --> DayStartTransition: Video ended / error
    DayStartTransition --> Playing: Fade in complete
    Playing --> Paused: Press P / Esc
    Paused --> Playing: Resume
    Playing --> DiaryOpen: Press J
    DiaryOpen --> Playing: Press J / Esc / Close
    Playing --> CaughtTransition: playerCaught (Day < 3 && < 4 AM)
    CaughtTransition --> Playing: Reset to 12:00 AM, next Day
    Playing --> EndingVideo: Escaped / 4 AM timeUp / No lives
    EndingVideo --> GameOverMenu: Video ended / error
    GameOverMenu --> [*]
```

## 2. Night Clock State Machine (`src/core/clock.ts`)

```mermaid
stateDiagram-v2
    [*] --> Hour12: 12:00 a.m. (0s)
    Hour12 --> Hour1: 120s elapsed (emit hourChanged 1)
    Hour1 --> Hour2: 240s elapsed (emit hourChanged 2)
    Hour2 --> EvilHour: 360s elapsed (emit hourChanged 3)
    EvilHour --> TimeUp: 600s elapsed (emit hourChanged 4 + timeUp)
    TimeUp --> [*]
```

## 3. Player Posture & Hiding State Machine

```mermaid
stateDiagram-v2
    [*] --> Standing
    Standing --> Crouching: Hold C (speed 1.3)
    Crouching --> Standing: Release C & canStand()
    Standing --> Running: Hold Shift + move & !exhausted (speed 5.4)
    Running --> Standing: Release Shift / stop
    Running --> Exhausted: stamina == 0
    Exhausted --> Standing: stamina >= 0.20 (resting refill ~3.5s full)
    Standing --> Hidden: Press E near wardrobe
    Crouching --> Hidden: Press E near wardrobe
    Hidden --> Standing: Press E (exitWardrobe)
```

## 4. Enemy AI State Machine (`src/enemy/brain.ts`)

```mermaid
stateDiagram-v2
    [*] --> Patrol
    Patrol --> Investigate: heardNoise OR loudness >= 1.0 OR alertTo()
    Patrol --> Chase: canSeePlayer
    Investigate --> Investigate: newer heardNoise (reset timer)
    Investigate --> Search: pause >= 2.2s after reaching point
    Investigate --> Chase: canSeePlayer
    Search --> Investigate: heardNoise
    Search --> Chase: canSeePlayer
    Search --> Patrol: searchTimer >= searchDuration (7.0s / 4.5s)
    Chase --> Search: playerHidden (4.5s) OR loseSight >= 2.0s (7.0s)
    Chase --> Caught: dist <= 1.35m & !hidden & !inTunnel & !blocked
    Patrol --> Caught: dist <= 1.35m & !hidden & !inTunnel & !blocked
    Caught --> [*]
```

## 5. Puzzle Progression Chain

```mermaid
stateDiagram-v2
    [*] --> Start
    Start --> ShedSolved: Match pots #1–#4 (reward: hammer)
    Start --> PumpSolved: Open 4 valves PSI low→high (reward: tunnel)
    PumpSolved --> ControlSolved: Flip 5 breakers safely (reward: power)
    Start --> ControlSolved: Wait safe interval (risky sparks/blackout)
    ControlSolved --> MirrorSolved: Touch anomaly mirror (reward: cctvAccess)
    MirrorSolved --> CctvSolved: Log Cam 4 code + open cabinet (reward: masterKey)
    ShedSolved --> PlanksBroken: Hammer gate planks
    CctvSolved --> GateUnlocked: Unlock lock with masterKey
    PlanksBroken --> Escaped: Push gate open + key
    GateUnlocked --> Escaped: Push gate open + planks broken
    Escaped --> [*]
```

## 6. Pump House Valve State Machine

```mermaid
stateDiagram-v2
    [*] --> AllClosed
    AllClosed --> Advancing: Correct valve turned
    Advancing --> Advancing: Next correct valve (timer reset)
    Advancing --> AllClosed: Wrong valve OR purple bypass trap
    Advancing --> ValveClosed: Open valve idle >= 20s (pressure bleed)
    ValveClosed --> Advancing: Re-open needed valve
    Advancing --> Drained: All 4 valves opened in order
    Drained --> [*]
```
