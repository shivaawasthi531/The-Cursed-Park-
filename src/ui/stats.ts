import type * as THREE from 'three';

export function createStats(renderer: THREE.WebGLRenderer, scene: THREE.Scene) {
  const el = document.createElement('pre');
  el.style.cssText = 'position:fixed;top:52px;left:18px;margin:0;padding:8px 10px;background:#000b;color:#7f7;font:12px monospace;pointer-events:none;z-index:10';
  document.body.append(el);

  let show = false;
  try { show = localStorage.getItem('showStats') === '1'; } catch {}
  el.hidden = !show;
  addEventListener('keydown', e => {
    if (e.code !== 'Backquote' || e.repeat) return;
    show = !show;
    el.hidden = !show;
    try { localStorage.setItem('showStats', show ? '1' : '0'); } catch {}
  });

  let frames = 0, work = 0, worst = 0, startTime = 0, last = performance.now();

  return {
    begin() {
      const now = performance.now();
      worst = Math.max(worst, now - last);
      last = startTime = now;
    },
    end() {
      const now = performance.now();
      work += now - startTime;
      frames++;
      const span = now - (this.since ?? (this.since = now));
      if (span < 500) return;
      const fps = frames * 1000 / span, cpu = work / frames;
      const mem = (performance as any).memory;
      const info = renderer.info;
      let meshes = 0;
      scene.traverse(object => {
        if (object.type === 'Mesh' || object.type === 'InstancedMesh') meshes++;
      });
      if (show) el.textContent = [
        `FPS        ${fps.toFixed(0)}`,
        `Frame      ${(1000 / fps).toFixed(1)} ms (worst ${worst.toFixed(0)})`,
        `CPU work   ${cpu.toFixed(1)} ms`,
        `CPU load   ${(cpu * fps / 10).toFixed(0)} %`,
        `Draw calls ${info.render.calls}`,
        `Triangles  ${(info.render.triangles / 1000).toFixed(0)}k`,
        `Meshes     ${meshes}`,
        `Geometries ${info.memory.geometries}`,
        `Textures   ${info.memory.textures}`,
        `JS memory  ${mem ? (mem.usedJSHeapSize / 1048576).toFixed(0) + ' MB' : 'n/a'}`,
      ].join('\n');
      frames = work = worst = 0;
      this.since = now;
    },
    since: undefined as number | undefined,
  };
}