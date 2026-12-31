import * as THREE from 'three';

const TITLE = 'THE CURSED PARK';
const BYLINE = 'by Rudraksh Solutionz';
const TYPE_MS = 260;       // per letter — slow, deliberate, creepy
const MIN_LOAD_MS = 7000;

const HINTS = [
  'Running is fast, but she can hear it. Press C to crouch.',
  'Break her line of sight, then hide.',
  'The carousel music can cover your footsteps.',
  'The Ferris wheel shows where she is.',
  'Restore power in the Control Room to wake the rides.',
  'Press M for the park map and J for your diary.',
  'Four torn diary pages hide another ending.',
  'At 3 a.m. she grows faster.',
  'Press E to open gates, take items and hide.',
  'Headphones on. Lights off.',
];

const BG_URL = '/Moonlit Haunted Carnival Gateway.png'; // public/loading-bg.png

const CSS = `
#loading{
  position:fixed;inset:0;z-index:20000;overflow:hidden;
  display:flex;flex-direction:column;align-items:center;justify-content:center;
  font-family:'Segoe UI',system-ui,-apple-system,sans-serif;color:#e9dcc9;
  background:#000;
  transition:opacity 1.6s ease;
  --red:#d1000f;
  --red-glow:#ff2a2a;
  perspective:900px;
}

/* ---- background image: starts dark, brightens naturally after title ---- */
#loading .bg{
  position:absolute;inset:-4%;
  background:url("${BG_URL}") center/cover no-repeat;
  filter:saturate(1.15) contrast(1.1) brightness(.28) hue-rotate(-5deg);
  transform:scale(1.06);
  animation:bgBreath 24s ease-in-out infinite alternate;
  transition:filter 2.6s cubic-bezier(.22,.9,.3,1);
  z-index:0;
}
#loading.bright .bg{
  filter:saturate(1.18) contrast(1.12) brightness(.72) hue-rotate(-5deg);
}
#loading .bg::after{
  content:'';position:absolute;inset:0;
  background:
    radial-gradient(ellipse at 50% 42%, rgba(0,0,0,0) 0%, rgba(6,2,8,.38) 42%, rgba(3,1,6,.88) 78%, #000 100%),
    linear-gradient(180deg, rgba(8,0,12,.70) 0%, rgba(6,0,10,.15) 32%, rgba(4,0,8,.58) 72%, #000 100%);
  transition:opacity 2.6s ease;
  opacity:.95;
}
#loading.bright .bg::after{opacity:.65}

#loading .mist{
  position:absolute;left:-30%;width:160%;height:46%;bottom:8%;
  pointer-events:none;z-index:1;
  background:radial-gradient(ellipse at 50% 50%, rgba(140,170,210,.18) 0%, rgba(120,150,200,.06) 40%, transparent 70%);
  animation:mistDrift 18s ease-in-out infinite alternate;
}
#loading .glow{
  position:absolute;inset:0;z-index:1;pointer-events:none;
  background:radial-gradient(circle at 50% 36%, rgba(255,30,30,.14) 0%, rgba(180,0,0,.06) 26%, transparent 58%);
  animation:glowPulse 6s ease-in-out infinite;
}

/* ---- title ---- */
#loading .content{
  position:relative;z-index:4;width:min(1100px,92vw);
  display:flex;flex-direction:column;align-items:center;justify-content:center;
  gap:clamp(10px,1.8vh,18px);padding-bottom:10vh;text-align:center;
  transform-style:preserve-3d;
}

#loading h1{
  margin:0;min-height:1.2em;
  font-size:clamp(22px,5.2vw,58px);   /* smaller title */
  letter-spacing:.16em;line-height:1.15;font-weight:700;
  color:var(--red);
  transform-style:preserve-3d;
  text-shadow:
    0 1px 0 #8a000a,0 2px 0 #770009,0 3px 0 #620008,0 4px 0 #4d0007,
    0 6px 18px rgba(0,0,0,.95),
    0 0 32px rgba(255,20,20,.50),0 0 70px rgba(255,0,0,.24);
  animation:flicker 7s infinite;
}
#loading .word{display:inline-block;white-space:nowrap;margin:0 .22em;transform-style:preserve-3d;position:relative}
#loading .ch{
  display:inline-block;position:relative;opacity:0;
  transform-origin:50% 100%;
  transform-style:preserve-3d;
  animation:typeIn 1.15s cubic-bezier(.16,1.18,.3,1) forwards;
  will-change:transform,opacity,filter;
}
@keyframes typeIn{
  0%{
    opacity:0;
    transform:translateY(.55em) translateZ(-110px) rotateX(-85deg) scale(1.7);
    filter:blur(6px) brightness(2.1);
    text-shadow:0 0 48px rgba(255,40,40,.85);
  }
  50%{opacity:1;filter:blur(1.5px) brightness(1.4)}
  75%{transform:translateY(-.03em) translateZ(4px) rotateX(3deg) scale(1.01);filter:blur(0) brightness(1.15)}
  100%{opacity:1;transform:none;filter:blur(0) brightness(1)}
}

/* subtle blood drips — fewer, thinner, softer */
#loading .ch .drip{
  position:absolute;bottom:-.02em;width:.055em;height:0;
  background:linear-gradient(180deg,#b3000b 0%,#750006 55%,#2e0002 100%);
  border-radius:0 0 50% 50% / 0 0 65% 65%;
  box-shadow:0 0 4px rgba(255,20,20,.35);
  opacity:0;pointer-events:none;
  animation:drip 5.2s ease-in infinite;
}
#loading .ch .drip.d1{left:34%}
@keyframes drip{
  0%{height:0;opacity:0;transform:translateY(0)}
  10%{opacity:.85;height:.16em}
  60%{opacity:.75;height:.24em;transform:translateY(.05em)}
  88%{opacity:.5;height:.32em;transform:translateY(.32em);border-radius:50%}
  100%{opacity:0;height:.34em;transform:translateY(.62em);border-radius:50%}
}

#loading .by{
  font-size:clamp(10px,1.8vw,13px);
  letter-spacing:.42em;text-transform:uppercase;
  color:#c7b6a2;text-shadow:0 2px 14px #000,0 0 18px rgba(255,60,60,.18);
  opacity:0;transform:translateY(8px) translateZ(-20px);
  transition:opacity 1.4s ease,transform 1.4s ease;
}
#loading .by.show{opacity:.85;transform:none}

/* ---- minimal dark loading bar (matches reference image) ---- */
#loading .panel{
  position:absolute;left:0;right:0;bottom:0;z-index:5;
  padding:0 0 11vh 0;
  display:flex;flex-direction:column;align-items:center;gap:8px;
  opacity:0;transform:translateY(10px);
  transition:opacity 1.1s ease,transform 1.1s ease;
}
#loading .panel.show{opacity:1;transform:none}

#loading .bar-wrap{
  width:min(620px,74vw);
  display:flex;flex-direction:column;gap:6px;
}
#loading .bar{
  width:100%;height:11px;border-radius:99px;position:relative;
  background:#1a1a1a;
  box-shadow:inset 0 1px 2px rgba(0,0,0,.9);
  overflow:hidden;
}
#loading .fill{
  height:100%;width:0%;border-radius:99px;
  background:linear-gradient(90deg,#cfcfcf,#ffffff);
  box-shadow:0 0 10px rgba(255,255,255,.35);
  transition:width .35s cubic-bezier(.3,.8,.4,1);
}
#loading .meta{
  display:flex;justify-content:space-between;align-items:center;
  font-size:11px;color:#8c8c8c;letter-spacing:.04em;
  font-variant-numeric:tabular-nums;
}
#loading .center-text{
  margin-top:10px;text-align:center;
  font-size:15px;color:#9a9a9a;letter-spacing:.02em;
  min-height:1.4em;
}
#loading .sub-text{
  font-size:10px;color:#5f5f5f;letter-spacing:.12em;margin-top:2px;
}
#loading .hint{
  position:absolute;bottom:2.5vh;left:0;right:0;text-align:center;
  font-size:11px;color:#6f6862;letter-spacing:.06em;
  opacity:.85;pointer-events:none;
}
#loading .hint b{color:#b3000b;letter-spacing:.2em;font-weight:700}

@keyframes flicker{0%,17%,21%,63%,100%{opacity:1}19%,61%{opacity:.32}65%{opacity:.78}}
@keyframes bgBreath{to{transform:scale(1.11) translateY(-1.2%)}}
@keyframes mistDrift{to{transform:translateX(9%)}}
@keyframes glowPulse{0%,100%{opacity:.85}50%{opacity:1}}
`;

export function createLoading() {
  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.append(style);

  const screen = document.createElement('div');
  screen.id = 'loading';
  screen.innerHTML = `
    <div class="bg"></div>
    <div class="mist"></div>
    <div class="glow"></div>

    <div class="content">
      <h1></h1>
      <div class="by">${BYLINE}</div>
    </div>

    <div class="panel">
      <div class="bar-wrap">
        <div class="bar"><div class="fill"></div></div>
        <div class="meta"><span class="pct">0%</span><span class="pct-end">100%</span></div>
      </div>
      <div class="center-text"></div>
      <div class="sub-text">you.exe</div>
      <div class="hint"></div>
    </div>`;
  document.body.append(screen);

  const q = (s: string) => screen.querySelector<HTMLElement>(s)!;

  const img = new Image();
  img.src = BG_URL;

  let filesPending = false;
  const manager = THREE.DefaultLoadingManager;
  manager.onStart = () => { filesPending = true; };
  manager.onLoad = () => { filesPending = false; };

  // Title: 3D flip-in + subtle single drip per letter
  let n = 0;
  q('h1').innerHTML = TITLE.split(' ').map(word =>
    `<span class="word">${[...word].map(c => {
      const idx = n++;
      return `<span class="ch" style="animation-delay:${idx * TYPE_MS}ms">${c}<span class="drip d1" style="animation-delay:${idx * TYPE_MS + 1100}ms"></span></span>`;
    }).join('')}</span>`
  ).join(' ');

  const titleMs = n * TYPE_MS + 800;

  // Stepped "real" loading: 0..50 quick, stall at 50, jump to 80, stall, then 99 -> 100
  const milestones = [12, 27, 38, 50, 50, 50, 63, 74, 80, 80, 80, 91, 96, 99, 100];
  const centerLines = [
    'Waking the park...',
    'Lighting the lamps...',
    'Locking the gates...',
    'Go on then.',
  ];

  let gameReady = false;
  let percent = 0;
  let target = 0;
  let stepIndex = 0;
  let began = 0;
  let timer = 0;

  function applyPercent() {
    q('.fill').style.width = `${percent}%`;
    q('.pct').textContent = `${percent}%`;
  }

  function update() {
    const t = performance.now() - began;

    // Advance milestones on a slow rhythm; hold on stalled steps
    const stepEvery = Math.max(420, (MIN_LOAD_MS - 800) / milestones.length);
    const wanted = Math.min(stepIndex, Math.floor(t / stepEvery));
    if (wanted > stepIndex) stepIndex = wanted;

    const stepped = milestones[Math.min(stepIndex, milestones.length - 1)];

    // Only finish when assets are ready, otherwise cap at 99
    const canFinish = gameReady && !filesPending && t > MIN_LOAD_MS;
    target = canFinish ? 100 : Math.min(99, stepped);

    // Smooth crawl toward target
    if (percent < target) {
      percent = Math.min(target, percent + Math.max(1, Math.ceil((target - percent) * 0.35)));
    }
    applyPercent();

    // center status text
    const lineIdx = percent >= 99 ? 3 : Math.min(2, Math.floor(percent / 34));
    q('.center-text').textContent = centerLines[lineIdx];

    // one rotating hint near bottom
    const hint = HINTS[Math.floor(t / 2800) % HINTS.length];
    q('.hint').innerHTML = `<b>HINT</b> &nbsp;${hint}`;

    if (percent >= 100) {
      clearInterval(timer);
      setTimeout(() => { screen.style.opacity = '0'; }, 650);
      setTimeout(() => screen.remove(), 2300);
    }
  }

  const intro = new Promise<void>(resolve => {
    // byline appears after title types
    setTimeout(() => q('.by').classList.add('show'), titleMs);

    // 2 seconds after byline appears -> brighten bg + show loading bar
    setTimeout(() => {
      screen.classList.add('bright');
      q('.panel').classList.add('show');
      began = performance.now();
      timer = window.setInterval(update, 60);
      update();
      setTimeout(resolve, 700);
    }, titleMs + 2200);
  });

  return {
    intro,
    done() { gameReady = true; },
    fail() {
      clearInterval(timer);
      q('h1').textContent = 'LOADING FAILED';
      q('h1').style.color = '#d1000f';
      q('.center-text').textContent = 'Something went wrong.';
    },
  };
}