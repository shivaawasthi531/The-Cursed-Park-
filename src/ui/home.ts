import { Howler } from 'howler';

const AUDIO_SETTINGS_KEY = 'cursedPark.audioSettings.v1';
const DEFAULT_VOLUME = 0.85;

function readAudioSettings(): { volume: number; muted: boolean } {
  try {
    const raw = localStorage.getItem(AUDIO_SETTINGS_KEY);
    if (!raw) return { volume: DEFAULT_VOLUME, muted: false };
    const parsed = JSON.parse(raw) as { volume?: number; muted?: boolean };
    return {
      volume: typeof parsed.volume === 'number' && Number.isFinite(parsed.volume)
        ? Math.max(0, Math.min(1, parsed.volume))
        : DEFAULT_VOLUME,
      muted: Boolean(parsed.muted),
    };
  } catch {
    return { volume: DEFAULT_VOLUME, muted: false };
  }
}

function writeAudioSettings(volume: number, muted: boolean): void {
  const v = Math.max(0, Math.min(1, volume));
  Howler.volume(v);
  Howler.mute(muted);
  try {
    localStorage.setItem(AUDIO_SETTINGS_KEY, JSON.stringify({ volume: v, muted }));
  } catch {
    // Ignore storage errors.
  }
}

const HOME_CSS = `
#start.tcp-home{
  position:fixed;inset:0;z-index:12000;
  background:#04141a;
  overflow:hidden;
  display:block;
  cursor:default;
  opacity:1;
  transition:opacity .65s ease;
}
#start.tcp-home.closing{
  opacity:0;
  pointer-events:none;
}
#start.tcp-home .home-scene{
  position:absolute;inset:0;width:100%;height:100%;
  border:0;display:block;pointer-events:none;
  background:#04141a;
}
#start.tcp-home .home-center{
  position:absolute;left:50%;top:50%;transform:translate(-50%,-46%);
  z-index:2;
  display:flex;flex-direction:column;align-items:center;gap:28px;
  text-align:center;
  width:min(92vw,780px);
}
#start.tcp-home .home-title{
  margin:0;
  font-family:'Georgia','Times New Roman',serif;
  font-size:clamp(28px,4.8vw,54px);
  font-weight:400;
  letter-spacing:.26em;
  text-indent:.26em;
  text-transform:uppercase;
  color:#ede7dc;
  text-shadow:0 3px 18px rgba(0,0,0,.85), 0 1px 4px rgba(0,0,0,.95);
  user-select:none;
}
#start.tcp-home .home-actions{
  display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;
}
#start.tcp-home .home-menu-item{
  position:relative;
  appearance:none;
  background:none;
  border:0;
  padding:6px 24px;
  color:rgba(235,229,219,.86);
  font-family:'Georgia','Times New Roman',serif;
  font-weight:400;
  letter-spacing:.34em;
  text-indent:.34em;
  text-transform:uppercase;
  text-shadow:0 2px 12px rgba(0,0,0,.92);
  cursor:pointer;
  transition:color .28s ease, letter-spacing .28s ease, text-indent .28s ease, opacity .28s ease, transform .28s ease;
}
#start.tcp-home .home-menu-item::before,
#start.tcp-home .home-menu-item::after{
  content:'';
  position:absolute;
  top:50%;
  width:18px;
  height:1px;
  background:rgba(218,195,182,.55);
  opacity:0;
  transition:opacity .28s ease, transform .28s ease;
}
#start.tcp-home .home-menu-item::before{
  right:100%;
  transform:translateY(-50%) translateX(8px);
}
#start.tcp-home .home-menu-item::after{
  left:100%;
  transform:translateY(-50%) translateX(-8px);
}
#start.tcp-home .home-menu-line{
  display:block;
  position:absolute;
  left:20px;right:20px;bottom:1px;
  height:1px;
  background:linear-gradient(90deg, transparent, rgba(235,229,219,.72), transparent);
  transform:scaleX(0);
  transform-origin:center;
  transition:transform .3s cubic-bezier(.22,.8,.32,1);
}
#start.tcp-home .tcp-play-link{
  font-size:17px;
  color:#f0eae0;
}
#start.tcp-home .tcp-settings-link{
  font-size:12.5px;
  color:rgba(220,213,202,.72);
}
#start.tcp-home .home-menu-item:hover,
#start.tcp-home .home-menu-item:focus-visible{
  outline:none;
  color:#ffffff;
  letter-spacing:.44em;
  text-indent:.44em;
}
#start.tcp-home .tcp-play-link:hover,
#start.tcp-home .tcp-play-link:focus-visible{
  text-shadow:0 2px 14px rgba(0,0,0,.95), 0 0 18px rgba(185,48,48,.38);
}
#start.tcp-home .home-menu-item:hover::before,
#start.tcp-home .home-menu-item:focus-visible::before,
#start.tcp-home .home-menu-item:hover::after,
#start.tcp-home .home-menu-item:focus-visible::after{
  opacity:1;
  transform:translateY(-50%) translateX(0);
}
#start.tcp-home .home-menu-item:hover .home-menu-line,
#start.tcp-home .home-menu-item:focus-visible .home-menu-line{
  transform:scaleX(1);
}
#start.tcp-home .home-menu-item:active{
  opacity:.65;
}
#start.tcp-home .tcp-btn{
  appearance:none;
  min-width:142px;
  padding:10px 26px;
  background:rgba(6,12,15,.58);
  border:1px solid rgba(230,224,214,.42);
  color:#ede7dc;
  font-family:'Georgia','Times New Roman',serif;
  font-size:12px;
  font-weight:400;
  letter-spacing:.3em;
  text-indent:.3em;
  text-transform:uppercase;
  cursor:pointer;
  backdrop-filter:blur(4px);
  -webkit-backdrop-filter:blur(4px);
  transition:background .2s ease, border-color .2s ease, color .2s ease, opacity .2s ease;
}
#start.tcp-home .tcp-btn:hover{
  background:rgba(16,22,26,.84);
  border-color:rgba(237,231,220,.88);
  color:#fff;
}
#start.tcp-home .tcp-btn:active{
  background:rgba(24,10,12,.86);
}
#start.tcp-home.closing .tcp-play-btn{
  display:inline-block !important;
  opacity:.5;
}
#start.tcp-home .home-settings-backdrop{
  position:absolute;inset:0;z-index:5;
  display:none;align-items:center;justify-content:center;
  background:rgba(2,6,8,.66);
  backdrop-filter:blur(3px);
  -webkit-backdrop-filter:blur(3px);
}
#start.tcp-home .home-settings-backdrop.open{
  display:flex;
}
#start.tcp-home .home-settings-panel{
  width:min(340px,88vw);
  padding:26px 28px 22px;
  background:rgba(8,12,15,.94);
  border:1px solid rgba(230,224,214,.28);
  color:#ebe5db;
  font-family:'Georgia','Times New Roman',serif;
  text-align:left;
  box-shadow:0 18px 46px rgba(0,0,0,.78);
}
#start.tcp-home .home-settings-panel h2{
  margin:0 0 20px;
  font-size:13px;font-weight:400;
  letter-spacing:.28em;text-transform:uppercase;
  color:#ebe5db;
  border-bottom:1px solid rgba(230,224,214,.16);
  padding-bottom:10px;
}
#start.tcp-home .setting-row{
  display:flex;align-items:center;justify-content:space-between;
  font-family:'Segoe UI',system-ui,sans-serif;
  font-size:11px;letter-spacing:.18em;text-transform:uppercase;
  color:#c2bbb0;
  margin-bottom:8px;
}
#start.tcp-home .setting-slider{
  width:100%;
  accent-color:#d8d0c4;
  cursor:pointer;
  margin:4px 0 18px;
}
#start.tcp-home .setting-toggle-row{
  display:flex;align-items:center;justify-content:space-between;
  font-family:'Segoe UI',system-ui,sans-serif;
  font-size:11px;letter-spacing:.18em;text-transform:uppercase;
  color:#c2bbb0;
  margin-bottom:22px;
}
#start.tcp-home .setting-mute-btn{
  appearance:none;
  padding:5px 14px;
  background:transparent;
  border:1px solid rgba(230,224,214,.32);
  color:#ebe5db;
  font-family:'Segoe UI',system-ui,sans-serif;
  font-size:10px;letter-spacing:.2em;text-transform:uppercase;
  cursor:pointer;
}
#start.tcp-home .setting-mute-btn.muted{
  border-color:#c96b6b;color:#e08282;
}
#start.tcp-home .setting-close-wrap{
  display:flex;justify-content:flex-end;
}
`;

export interface HomeScreenHandle {
  playButton: HTMLButtonElement;
  show(): void;
  hide(): Promise<void>;
  hideImmediate(): void;
  isVisible(): boolean;
}

export function createHomeScreen(container: HTMLElement): HomeScreenHandle {
  if (!document.getElementById('tcp-home-style')) {
    const style = document.createElement('style');
    style.id = 'tcp-home-style';
    style.textContent = HOME_CSS;
    document.head.append(style);
  }

  const audio = readAudioSettings();
  Howler.volume(audio.volume);
  Howler.mute(audio.muted);

  container.className = 'tcp-home';
  container.style.display = 'block';
  container.innerHTML = `
    <iframe class="home-scene" src="./cursed-scene.html" title="The Cursed Park" tabindex="-1" aria-hidden="true"></iframe>
    <div class="home-center">
      <h1 class="home-title">The Cursed Park</h1>
      <div class="home-actions">
        <button type="button" class="home-menu-item tcp-play-link tcp-play-btn" id="tcp-play-btn">PLAY<span class="home-menu-line"></span></button>
        <button type="button" class="home-menu-item tcp-settings-link" id="tcp-settings-btn">SETTINGS<span class="home-menu-line"></span></button>
      </div>
    </div>
    <div class="home-settings-backdrop" id="tcp-settings-backdrop" aria-hidden="true">
      <div class="home-settings-panel" role="dialog" aria-label="Settings">
        <h2>Settings</h2>
        <div class="setting-row">
          <label for="tcp-volume-slider">Sound Volume</label>
          <span id="tcp-volume-value">${Math.round(audio.volume * 100)}%</span>
        </div>
        <input id="tcp-volume-slider" class="setting-slider" type="range" min="0" max="100" step="1" value="${Math.round(audio.volume * 100)}">
        <div class="setting-toggle-row">
          <span>Audio</span>
          <button type="button" class="setting-mute-btn${audio.muted ? ' muted' : ''}" id="tcp-mute-btn">${audio.muted ? 'MUTED' : 'ON'}</button>
        </div>
        <div class="setting-close-wrap">
          <button type="button" class="tcp-btn" id="tcp-settings-close" style="min-width:104px;padding:8px 18px;font-size:11px">Close</button>
        </div>
      </div>
    </div>
  `;

  const iframe = container.querySelector<HTMLIFrameElement>('.home-scene')!;
  const playButton = container.querySelector<HTMLButtonElement>('#tcp-play-btn')!;
  const settingsBtn = container.querySelector<HTMLButtonElement>('#tcp-settings-btn')!;
  const settingsBackdrop = container.querySelector<HTMLElement>('#tcp-settings-backdrop')!;
  const settingsClose = container.querySelector<HTMLButtonElement>('#tcp-settings-close')!;
  const volumeSlider = container.querySelector<HTMLInputElement>('#tcp-volume-slider')!;
  const volumeValue = container.querySelector<HTMLElement>('#tcp-volume-value')!;
  const muteBtn = container.querySelector<HTMLButtonElement>('#tcp-mute-btn')!;

  let currentVolume = audio.volume;
  let currentMuted = audio.muted;

  const syncMuteUi = () => {
    muteBtn.textContent = currentMuted ? 'MUTED' : 'ON';
    muteBtn.classList.toggle('muted', currentMuted);
  };

  volumeSlider.addEventListener('input', () => {
    currentVolume = Number(volumeSlider.value) / 100;
    volumeValue.textContent = `${volumeSlider.value}%`;
    if (currentMuted && currentVolume > 0) {
      currentMuted = false;
      syncMuteUi();
    }
    writeAudioSettings(currentVolume, currentMuted);
  });

  muteBtn.addEventListener('click', () => {
    currentMuted = !currentMuted;
    syncMuteUi();
    writeAudioSettings(currentVolume, currentMuted);
  });

  const openSettings = () => {
    settingsBackdrop.classList.add('open');
    settingsBackdrop.setAttribute('aria-hidden', 'false');
  };
  const closeSettings = () => {
    settingsBackdrop.classList.remove('open');
    settingsBackdrop.setAttribute('aria-hidden', 'true');
  };

  settingsBtn.addEventListener('click', openSettings);
  settingsClose.addEventListener('click', closeSettings);
  settingsBackdrop.addEventListener('click', e => {
    if (e.target === settingsBackdrop) closeSettings();
  });
  window.addEventListener('keydown', e => {
    if (e.code === 'Escape' && settingsBackdrop.classList.contains('open')) closeSettings();
  });

  return {
    playButton,
    show() {
      if (!iframe.getAttribute('src')) iframe.setAttribute('src', './cursed-scene.html');
      container.classList.remove('closing');
      container.style.display = 'block';
    },
    hideImmediate() {
      closeSettings();
      container.classList.remove('closing');
      container.style.display = 'none';
      // Stop animating the background scene during gameplay to free CPU/GPU.
      iframe.removeAttribute('src');
    },
    hide() {
      closeSettings();
      return new Promise<void>(resolve => {
        container.classList.add('closing');
        window.setTimeout(() => {
          container.style.display = 'none';
          container.classList.remove('closing');
          // Stop animating the background scene during gameplay to free CPU/GPU.
          iframe.removeAttribute('src');
          resolve();
        }, 650);
      });
    },
    isVisible: () => container.style.display !== 'none',
  };
}
