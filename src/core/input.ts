export class Input {
  private keys = new Set<string>();
  lookX = 0; lookY = 0;
  private stick = { x: 0, z: 0 };
  private turn = { x: 0, z: 0 };
  private used = false;

  constructor(canvas: HTMLElement, start: HTMLElement) {
    const touch = matchMedia('(pointer: coarse)').matches;
    addEventListener('keydown', e => {
      this.keys.add(e.code);
      if (e.code === 'KeyE' && !e.repeat) this.used = true;
    });
    addEventListener('keyup', e => this.keys.delete(e.code));
    addEventListener('blur', () => this.keys.clear());
    const lock = () => { if (!touch) canvas.requestPointerLock(); };
    start.addEventListener('click', () => {
      start.style.display = 'none';
      lock();
      if (touch) this.createTouchUi(canvas);
    }, { once: true });
    canvas.addEventListener('click', lock);
    addEventListener('mousemove', e => {
      if (document.pointerLockElement) { this.lookX += e.movementX; this.lookY += e.movementY; }
    });
  }

  private createTouchUi(canvas: HTMLElement) {
    const ui = document.createElement('div');
    ui.style.cssText = 'position:fixed;inset:0;pointer-events:none;user-select:none;-webkit-user-select:none';
    canvas.after(ui);
    const base = 'position:absolute;pointer-events:auto;touch-action:none;border-radius:50%;border:2px solid #fff5;background:#0006;';

    const joystick = (side: string, out: { x: number; z: number }) => {
      const pad = document.createElement('div'), knob = document.createElement('div');
      pad.style.cssText = `${base}${side}:24px;bottom:28px;width:120px;height:120px`;
      knob.style.cssText = 'position:absolute;left:35px;top:35px;width:46px;height:46px;border-radius:50%;background:#fff7';
      pad.append(knob);
      ui.append(pad);
      let id = -1;
      const move = (e: PointerEvent) => {
        if (e.pointerId !== id) return;
        const r = pad.getBoundingClientRect();
        let x = (e.clientX - r.left - 60) / 45, z = (e.clientY - r.top - 60) / 45;
        const len = Math.hypot(x, z);
        if (len > 1) { x /= len; z /= len; }
        out.x = x; out.z = z;
        knob.style.transform = `translate(${x * 37}px,${z * 37}px)`;
      };
      const end = (e: PointerEvent) => {
        if (e.pointerId !== id) return;
        id = -1; out.x = out.z = 0; knob.style.transform = '';
      };
      pad.addEventListener('pointerdown', e => { id = e.pointerId; pad.setPointerCapture(id); move(e); });
      pad.addEventListener('pointermove', move);
      pad.addEventListener('pointerup', end);
      pad.addEventListener('pointercancel', end);
    };
    joystick('left', this.stick);
    joystick('right', this.turn);

    const button = (text: string, right: number, bottom: number, down: () => void, up?: () => void) => {
      const b = document.createElement('div');
      b.textContent = text;
      b.style.cssText = `${base}right:${right}px;bottom:${bottom}px;width:54px;height:54px;display:grid;place-content:center;font-size:12px`;
      b.addEventListener('pointerdown', e => { b.setPointerCapture(e.pointerId); down(); });
      if (up) { b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); }
      ui.append(b);
    };
    const press = (code: string) => dispatchEvent(new KeyboardEvent('keydown', { code }));
    button('USE', 160, 40, () => { this.used = true; });
    button('RUN', 160, 104, () => this.keys.add('ShiftLeft'), () => this.keys.delete('ShiftLeft'));
    button('DUCK', 96, 162, () => { if (!this.keys.delete('KeyC')) this.keys.add('KeyC'); });
    button('MAP', 30, 162, () => press('KeyM'));
    button('DIARY', 160, 168, () => press('KeyJ'));

    let last = performance.now();
    const rotate = (now: number) => { // right stick turns the camera
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      this.lookX += this.turn.x * Math.abs(this.turn.x) * 1100 * dt;
      this.lookY += this.turn.z * Math.abs(this.turn.z) * 700 * dt;
      requestAnimationFrame(rotate);
    };
    requestAnimationFrame(rotate);
  }

  private k(c: string) { return this.keys.has(c) ? 1 : 0; }
  get moveX() { return this.k('KeyD') - this.k('KeyA') + this.stick.x; }
  get moveZ() { return this.k('KeyS') - this.k('KeyW') + this.stick.z; }
  get run() { return this.keys.has('ShiftLeft'); }
  get crouch() { return this.keys.has('KeyC'); }
  takeUse() { const u = this.used; this.used = false; return u; }
}