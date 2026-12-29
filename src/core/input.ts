export class Input {
  private keys = new Set<string>();
  lookX = 0; lookY = 0;
  private stick = { x: 0, z: 0 };
  private used = false;

  constructor(canvas: HTMLElement, start: HTMLElement) {
    addEventListener('keydown', e => {
      this.keys.add(e.code);
      if (e.code === 'KeyE' && !e.repeat) this.used = true;
    });
    addEventListener('keyup', e => this.keys.delete(e.code));
    addEventListener('blur', () => this.keys.clear());
    start.addEventListener('click', () => {
      start.style.display = 'none';
      if (!matchMedia('(pointer: coarse)').matches) canvas.requestPointerLock();
    });
    canvas.addEventListener('click', () => {
      if (!matchMedia('(pointer: coarse)').matches) canvas.requestPointerLock();
    });
    addEventListener('mousemove', e => {
      if (document.pointerLockElement) { this.lookX += e.movementX; this.lookY += e.movementY; }
    });
    // touch: left half moves, right half looks
    const touches = new Map<number, { x: number; y: number; move: boolean }>();
    canvas.addEventListener('pointerdown', e => {
      if (e.pointerType === 'touch') touches.set(e.pointerId, { x: e.clientX, y: e.clientY, move: e.clientX < innerWidth / 2 });
    });
    canvas.addEventListener('pointermove', e => {
      const t = touches.get(e.pointerId);
      if (!t) return;
      if (t.move) {
        this.stick = { x: (e.clientX - t.x) / 60, z: (e.clientY - t.y) / 60 };
      } else {
        this.lookX += (e.clientX - t.x) * 2; this.lookY += (e.clientY - t.y) * 2;
        t.x = e.clientX; t.y = e.clientY;
      }
    });
    const end = (e: PointerEvent) => {
      if (touches.get(e.pointerId)?.move) this.stick = { x: 0, z: 0 };
      touches.delete(e.pointerId);
    };
    addEventListener('pointerup', end);
    addEventListener('pointercancel', end);
  }
  private k(c: string) { return this.keys.has(c) ? 1 : 0; }
  get moveX() { return this.k('KeyD') - this.k('KeyA') + this.stick.x; }
  get moveZ() { return this.k('KeyS') - this.k('KeyW') + this.stick.z; }
  get run() { return this.keys.has('ShiftLeft'); }
  get crouch() { return this.keys.has('KeyC'); }
  takeUse() { const u = this.used; this.used = false; return u; }
}
