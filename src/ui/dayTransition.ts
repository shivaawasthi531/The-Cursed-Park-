const DAY_CSS = `
#tcp-day-overlay{
  position:fixed;inset:0;z-index:15000;
  display:none;flex-direction:column;align-items:center;justify-content:center;
  background:#000;
  color:#e8e2d8;
  font-family:'Georgia','Times New Roman',serif;
  text-align:center;
  opacity:0;
  transition:opacity .5s ease;
  pointer-events:auto;
}
#tcp-day-overlay.visible{
  display:flex;opacity:1;
}
#tcp-day-overlay .day-inner{
  display:flex;flex-direction:column;align-items:center;gap:12px;
  opacity:0;
  transition:opacity .7s ease;
}
#tcp-day-overlay .day-inner.show{
  opacity:1;
}
#tcp-day-overlay .day-title{
  margin:0;
  font-size:clamp(22px,2.8vw,32px);
  font-weight:400;
  letter-spacing:.38em;
  text-indent:.38em;
  text-transform:uppercase;
  color:#ebe5db;
}
#tcp-day-overlay .day-meta{
  margin:0;
  font-family:'Segoe UI',system-ui,sans-serif;
  font-size:11px;
  font-weight:400;
  letter-spacing:.26em;
  text-indent:.26em;
  text-transform:uppercase;
  color:#7e786f;
}
`;

const wait = (ms: number) => new Promise<void>(resolve => window.setTimeout(resolve, ms));

function metaForDay(day: number, livesRemaining: number): string {
  if (day === 1) return '12:00 A.M.';
  if (livesRemaining === 1) return '12:00 A.M. · FINAL LIFE';
  return `12:00 A.M. · ${livesRemaining} LIVES REMAIN`;
}

export function createDayTransition() {
  if (!document.getElementById('tcp-day-style')) {
    const style = document.createElement('style');
    style.id = 'tcp-day-style';
    style.textContent = DAY_CSS;
    document.head.append(style);
  }

  const overlay = document.createElement('div');
  overlay.id = 'tcp-day-overlay';
  overlay.innerHTML = `
    <div class="day-inner">
      <div class="day-title">DAY 1</div>
      <div class="day-meta">12:00 A.M.</div>
    </div>
  `;
  document.body.append(overlay);

  const inner = overlay.querySelector<HTMLElement>('.day-inner')!;
  const titleEl = overlay.querySelector<HTMLElement>('.day-title')!;
  const metaEl = overlay.querySelector<HTMLElement>('.day-meta')!;

  let active = false;
  let revealAllowed = false;

  const playCard = async (
    day: number,
    livesRemaining: number,
    onCovered?: () => void,
    onBeforeReveal?: () => void,
    holdMs = 1550,
  ): Promise<void> => {
    active = true;
    revealAllowed = false;
    inner.classList.remove('show');
    titleEl.textContent = `DAY ${day}`;
    metaEl.textContent = metaForDay(day, livesRemaining);

    // Fade directly to solid black ON TOP of whatever is showing (Home screen or game)
    // so the frozen canvas between screens is never exposed.
    overlay.style.opacity = '0';
    overlay.style.display = 'flex';
    void overlay.offsetWidth;
    overlay.style.opacity = '1';
    overlay.classList.add('visible');

    await wait(520);
    onCovered?.();

    inner.classList.add('show');
    await wait(holdMs);

    inner.classList.remove('show');
    await wait(650);

    // Start/resume live game frames WHILE the screen is still solid black
    // so the first revealed pixel is live gameplay, never a frozen frame.
    revealAllowed = true;
    onBeforeReveal?.();
    await wait(120);

    overlay.style.opacity = '0';
    await wait(520);
    overlay.classList.remove('visible');
    overlay.style.display = 'none';
    overlay.style.opacity = '';
    active = false;
  };

  return {
    isActive: () => active,
    /** True only while the black overlay is blocking gameplay (false during final fade-out so game renders live). */
    isBlocking: () => active && !revealAllowed,

    async showStartSequence(
      day: number,
      livesRemaining: number,
      onCovered?: () => void,
      onBeforeReveal?: () => void,
    ): Promise<void> {
      await playCard(day, livesRemaining, onCovered, onBeforeReveal, 1500);
    },

    async showDay(
      day: number,
      livesRemaining: number,
      onCovered?: () => void,
      onBeforeReveal?: () => void,
    ): Promise<void> {
      await playCard(day, livesRemaining, onCovered, onBeforeReveal, 1750);
    },
  };
}
