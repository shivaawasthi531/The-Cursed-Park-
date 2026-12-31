import { on } from '../shared/events';

const INTRO_LINES: ReadonlyArray<{ text: string; duration: number }> = [
  { text: '12:00 a.m. — The park gates bolted shut behind you.', duration: 3.4 },
  { text: 'A battered torch. Slot 1. Press F to switch it on.', duration: 3.2 },
  { text: 'Find the Hammer, restore Power, unlock the CCTV Room, and take the Master Key.', duration: 4.2 },
  { text: 'Be out before 4:00 a.m. — or the gates vanish.', duration: 3.4 },
];

export function createSubtitles() {
  const el = document.createElement('div');
  el.style.cssText =
    'position:fixed;left:50%;bottom:134px;transform:translateX(-50%);max-width:min(680px,88vw);' +
    'text-align:center;color:#e6d9bf;font:italic 15px/1.45 Georgia,serif;' +
    'text-shadow:0 2px 6px #000,0 0 12px rgba(0,0,0,0.85);' +
    'pointer-events:none;z-index:12;opacity:0;transition:opacity 0.45s ease;';
  document.body.append(el);

  const queue: Array<{ text: string; duration: number; color?: string }> = [];
  let remaining = 0;
  let lastNoiseBark = -99;
  let elapsed = 0;
  let wasHidden = false;

  const showNow = (text: string, duration = 3.0, color = '#e6d9bf') => {
    el.textContent = text;
    el.style.color = color;
    el.style.opacity = '1';
    remaining = duration;
  };

  const enqueue = (text: string, duration = 3.0, color = '#e6d9bf') => {
    if (remaining <= 0) showNow(text, duration, color);
    else queue.push({ text, duration, color });
  };

  // Event-driven diegetic barks matching the Interaction & Dialogue Prompts document.
  on('puzzleSolved', ({ reward }) => {
    if (reward === 'hammer') {
      enqueue('The shelf swings open — a hammer, caked in rust.', 3.4);
    } else if (reward === 'tunnel') {
      enqueue('Steam hisses free. Cooling redirected to the Control Room.', 3.6);
    } else if (reward === 'power') {
      enqueue('Power restored to the park. The wheel groans awake.', 3.8, '#cde8ff');
    } else if (reward === 'cctvAccess') {
      enqueue('The glass splits down the middle. A keypad somewhere just clicked on.', 3.8, '#b8f0d4');
    } else if (reward === 'masterKey') {
      enqueue('A heavy brass key. This opens something bigger than a shed.', 3.8, '#f4d278');
    }
  });

  on('itemUsed', ({ item, target }) => {
    if (item === 'hammer' && target === 'gatePlanks') {
      enqueue('The boards crack loose, one by one.', 2.8);
    } else if (item === 'masterKey' && target === 'gateLock') {
      enqueue('The key turns. The gate swings open at last.', 3.2, '#f4d278');
    }
  });

  on('powerBlackout', () => {
    showNow("Everything goes black. Your torch won't catch.", 3.6, '#ff8d7a');
  });

  on('cctvAlert', ({ active }) => {
    if (active) {
      showNow("The active camera light turns red. She knows you're watching.", 3.4, '#ff6868');
    }
  });

  on('playerHidden', ({ hidden }) => {
    if (hidden && !wasHidden) showNow("Don't move. Don't breathe.", 2.8, '#cfd6df');
    if (!hidden && wasHidden) showNow('The footsteps pass. Silence again.', 2.6, '#d9ccb2');
    wasHidden = hidden;
  });

  on('playerNoise', ({ loudness }) => {
    if (loudness >= 1.2 && elapsed - lastNoiseBark > 5.0) {
      lastNoiseBark = elapsed;
      showNow('Something heard that.', 2.6, '#ffb28a');
    }
  });

  on('clueFound', ({ id }) => {
    if (id === 'garden-order-1') showNow('Three symbols, scratched in by a shaking hand.', 3.0);
    else if (id === 'garden-order-2') showNow("The ink's smudged — but two more symbols survive.", 3.0);
    else if (id === 'cctv-cabinet-code') showNow('Three digits. Burned into memory now.', 3.0, '#f4d278');
  });

  on('lightsRestored', () => {
    showNow('The floodlights snap on, and the shadows finally move.', 3.4, '#ffe5a3');
  });

  on('hourChanged', ({ hour }) => {
    if (hour === 3) {
      showNow("3:00 a.m. — Four minutes left. She's hunting faster now.", 4.2, '#ff4d4d');
    }
  });

  return {
    playIntro() {
      INTRO_LINES.forEach(line => enqueue(line.text, line.duration));
    },
    say(text: string, duration = 3.0, color = '#e6d9bf') {
      showNow(text, duration, color);
    },
    update(dt: number) {
      elapsed += dt;
      if (remaining > 0) {
        remaining -= dt;
        if (remaining <= 0) {
          const next = queue.shift();
          if (next) showNow(next.text, next.duration, next.color);
          else el.style.opacity = '0';
        }
      }
    },
  };
}
