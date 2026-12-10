// Map view for DayZ Mod Maker: a top-down map on a canvas that you can zoom (wheel), move (drag) and click.
// x runs west to east and z south to north, the same as in-game positions, iZurvive and admin tools.
(function (root) {
  'use strict';

  const STYLE = {
    object: { fill: '#e0702f', ring: '#1b1309' },
    removal: { fill: '#ff8a73', ring: '#3a120c' },
    zone: { fill: 'rgba(159,196,106,0.18)', ring: '#9fc46a' },
    point: { fill: '#8fc3ff', ring: '#0f1a26' },
    vehicle: { fill: '#f2c94c', ring: '#221a05' },
    drop: { fill: '#e85d75', ring: '#2a0a10' },
  };
  const ORDER = { zone: 0, removal: 1, drop: 2, point: 3, vehicle: 4, object: 5 };
  const HIT = 10; // px

  // canvas: the <canvas>; o: { size (number or function), view, image, markers(), tool(), onPlace(x, z), onMove(m, x, z, done), onSelect(m), onDelete(m), onHover(x, z),
  //   onRotate(m, degrees) and onDuplicate(m) (optional), onMeasure(metres or null) (optional) }
  // A marker with a yaw (degrees, 0 = north, 90 = east) gets a line showing which way it faces.
  // The "measure" tool is handled here: click two points to see the distance between them.
  // o.view ({ scale, cx, cz }) is kept by the caller so zoom and position survive a re-render.
  function mount(canvas, o) {
    const ctx = canvas.getContext('2d');
    const view = o.view;
    const size = () => Number(typeof o.size === 'function' ? o.size() : o.size) || 15360;
    let W = 0, H = 0, selected = null, drag = null, hover = null;
    let measure = []; // up to two [x, z] points, plus the mouse while measuring
    let mouse = null;
    const measuring = () => o.tool() === 'measure';

    const toScreen = (x, z) => [W / 2 + (x - view.cx) * view.scale, H / 2 - (z - view.cz) * view.scale];
    const toWorld = (sx, sy) => [view.cx + (sx - W / 2) / view.scale, view.cz - (sy - H / 2) / view.scale];
    const round = (v) => Math.round(v * 10) / 10;
    const local = (e) => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    const minScale = () => Math.min(W, H) / size() * 0.5;
    const same = (a, b) => a && b && a.kind === b.kind && a.i === b.i;

    function fit() {
      view.scale = Math.min(W, H) / size() * 0.94;
      view.cx = size() / 2;
      view.cz = size() / 2;
      draw();
    }
    function resize() {
      const dpr = window.devicePixelRatio || 1;
      W = canvas.clientWidth;
      H = canvas.clientHeight;
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (!view.scale) fit(); else draw();
    }

    function gridStep() {
      for (const s of [50, 100, 250, 500, 1000, 2000, 5000]) if (s * view.scale >= 70) return s;
      return 5000;
    }
    function draw() {
      if (!W) return;
      ctx.clearRect(0, 0, W, H);
      ctx.fillStyle = '#12160d';
      ctx.fillRect(0, 0, W, H);
      const [x0, y0] = toScreen(0, size());
      const [x1, y1] = toScreen(size(), 0);
      if (o.image) {
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(o.image, x0, y0, x1 - x0, y1 - y0);
      } else {
        ctx.fillStyle = '#1f2618';
        ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
      }
      // grid with coordinates
      const step = gridStep();
      ctx.lineWidth = 1;
      ctx.font = '12px "Cascadia Mono", Consolas, monospace';
      ctx.textBaseline = 'top';
      for (let g = 0; g <= size() + 0.1; g += step) {
        const [sx] = toScreen(g, 0);
        const [, sy] = toScreen(0, g);
        const major = g % (step * 2) === 0;
        ctx.strokeStyle = o.image ? `rgba(255,255,255,${major ? 0.28 : 0.14})` : `rgba(200,185,138,${major ? 0.22 : 0.1})`;
        ctx.beginPath(); ctx.moveTo(sx + 0.5, Math.max(y0, 0)); ctx.lineTo(sx + 0.5, Math.min(y1, H)); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(Math.max(x0, 0), sy + 0.5); ctx.lineTo(Math.min(x1, W), sy + 0.5); ctx.stroke();
        const label = step >= 1000 ? g / 1000 + ' km' : g + ' m';
        ctx.fillStyle = 'rgba(236,230,210,0.75)';
        if (sx > 4 && sx < W - 40) ctx.fillText(label, sx + 4, Math.max(y0, 0) + 4);
        if (sy > Math.max(y0, 0) + 20 && sy < H - 10 && g > 0) ctx.fillText(label, Math.max(x0, 0) + 4, sy + 3);
      }
      ctx.strokeStyle = 'rgba(200,185,138,0.6)';
      ctx.strokeRect(x0 + 0.5, y0 + 0.5, x1 - x0, y1 - y0);
      if (!o.image && view.scale <= Math.min(W, H) / size()) {
        ctx.fillStyle = 'rgba(176,170,146,0.55)';
        ctx.font = '15px "Segoe UI", system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('Add a map picture (button below) to see the terrain', (x0 + x1) / 2, (y0 + y1) / 2 - 8);
        ctx.textAlign = 'left';
      }

      // markers: zones and removal circles first, then points and objects on top
      const list = o.markers();
      list.sort((a, b) => (ORDER[a.kind] ?? 9) - (ORDER[b.kind] ?? 9));
      ctx.font = '12px "Segoe UI", system-ui, sans-serif';
      const labels = [];
      for (const m of list) {
        const [sx, sy] = toScreen(m.x, m.z);
        if (sx < -2000 || sy < -2000 || sx > W + 2000 || sy > H + 2000) continue;
        const st = STYLE[m.kind] || STYLE.object;
        const sel = same(m, selected) || same(m, hover);
        if (same(m, selected)) { // a ring round the marker being edited
          ctx.strokeStyle = '#ece6d2'; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.arc(sx, sy, 12, 0, Math.PI * 2); ctx.stroke();
        }
        const r = m.r ? Math.max(4, m.r * view.scale) : 0;
        ctx.lineWidth = sel ? 3 : 1.5;
        if (m.kind === 'zone') {
          ctx.fillStyle = st.fill; ctx.strokeStyle = st.ring;
          ctx.beginPath(); ctx.arc(sx, sy, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          dot(sx, sy, 4, st.ring, '#12160d');
        } else if (m.kind === 'removal') {
          ctx.strokeStyle = st.fill;
          ctx.setLineDash([5, 4]);
          ctx.beginPath(); ctx.arc(sx, sy, r, 0, Math.PI * 2); ctx.stroke();
          ctx.setLineDash([]);
          ctx.lineWidth = sel ? 3 : 2.2;
          ctx.beginPath(); ctx.moveTo(sx - 5, sy - 5); ctx.lineTo(sx + 5, sy + 5); ctx.moveTo(sx + 5, sy - 5); ctx.lineTo(sx - 5, sy + 5); ctx.stroke();
        } else if (m.kind === 'point') {
          dot(sx, sy, sel ? 7 : 6, st.fill, st.ring);
        } else if (m.kind === 'drop') { // a diamond: where crates land
          const s = sel ? 9 : 7;
          ctx.fillStyle = st.fill; ctx.strokeStyle = st.ring; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.moveTo(sx, sy - s); ctx.lineTo(sx + s, sy); ctx.lineTo(sx, sy + s); ctx.lineTo(sx - s, sy); ctx.closePath(); ctx.fill(); ctx.stroke();
        } else if (m.kind === 'vehicle') {
          dot(sx, sy, sel ? 8 : 7, st.fill, st.ring);
        } else {
          ctx.fillStyle = st.fill; ctx.strokeStyle = st.ring;
          const s = sel ? 10 : 8;
          ctx.fillRect(sx - s / 2, sy - s / 2, s, s); ctx.strokeRect(sx - s / 2, sy - s / 2, s, s);
        }
        if (m.yaw != null && Number.isFinite(m.yaw)) { // which way it faces
          const a = m.yaw * Math.PI / 180, len = sel ? 18 : 15;
          ctx.strokeStyle = '#ece6d2'; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx + Math.sin(a) * len, sy - Math.cos(a) * len); ctx.stroke();
        }
        if (m.label && (m.kind === 'zone' || m.kind === 'drop' || sel || view.scale > 0.35 || (m.kind === 'removal' && r > 14))) {
          const above = m.kind === 'zone' && r > 24; // zone names sit on top of their circle
          labels.push({ text: m.label, x: above ? sx - ctx.measureText(m.label).width / 2 : sx + 9, y: above ? sy - r - 9 : sy - 7, rank: sel ? 0 : m.kind === 'zone' ? 1 : 2 });
        }
      }
      // labels last, most important first; one that would cover another is left out (hover to see it)
      const placed = [];
      labels.sort((a, b) => a.rank - b.rank);
      for (const l of labels) {
        const w = ctx.measureText(l.text).width + 6;
        const box = [l.x - 3, l.y - 2, w, 16];
        if (l.rank && placed.some((p) => box[0] < p[0] + p[2] && p[0] < box[0] + box[2] && box[1] < p[1] + p[3] && p[1] < box[1] + box[3])) continue;
        placed.push(box);
        label(l.text, l.x, l.y);
      }
      drawMeasure();
    }
    function distText(m) { return m >= 1000 ? (m / 1000).toFixed(2) + ' km' : Math.round(m) + ' m'; }
    function measured() {
      const pts = measure.length === 1 && mouse && measuring() ? [measure[0], mouse] : measure;
      return pts.length === 2 ? pts : null;
    }
    function drawMeasure() {
      if (!measure.length) return;
      const pts = measured();
      const [ax, ay] = toScreen(measure[0][0], measure[0][1]);
      ctx.setLineDash([]);
      if (pts) {
        const [bx, by] = toScreen(pts[1][0], pts[1][1]);
        ctx.strokeStyle = 'rgba(18,22,13,0.8)'; ctx.lineWidth = 5;
        ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
        ctx.strokeStyle = '#ffe08a'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
        dot(bx, by, 4, '#ffe08a', '#12160d');
        const d = Math.hypot(pts[1][0] - pts[0][0], pts[1][1] - pts[0][1]);
        ctx.font = 'bold 13px "Segoe UI", system-ui, sans-serif';
        label(distText(d), (ax + bx) / 2 + 8, (ay + by) / 2 - 8);
        ctx.font = '12px "Segoe UI", system-ui, sans-serif';
      }
      dot(ax, ay, 4, '#ffe08a', '#12160d');
    }
    function dot(x, y, r, fill, ring) {
      ctx.fillStyle = fill; ctx.strokeStyle = ring; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
    function label(text, x, y) {
      const w = ctx.measureText(text).width;
      ctx.fillStyle = 'rgba(18,22,13,0.82)';
      ctx.fillRect(x - 3, y - 2, w + 6, 16);
      ctx.fillStyle = '#ece6d2';
      ctx.fillText(text, x, y);
    }

    function hitTest([px, py]) {
      const list = o.markers();
      let best = null, bestD = HIT;
      for (const m of list) {
        const [sx, sy] = toScreen(m.x, m.z);
        const d = Math.hypot(sx - px, sy - py);
        if (d <= bestD) { best = m; bestD = d; }
      }
      return best;
    }

    canvas.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      canvas.focus({ preventScroll: true });
      canvas.setPointerCapture(e.pointerId);
      const p = local(e);
      const hit = measuring() ? null : hitTest(p);
      drag = { start: p, hit, moved: false, cx: view.cx, cz: view.cz };
      if (hit) { selected = hit; o.onSelect(hit); }
      draw();
    });
    canvas.addEventListener('pointermove', (e) => {
      const p = local(e);
      const [x, z] = toWorld(p[0], p[1]);
      o.onHover(round(x), round(z));
      mouse = [x, z];
      if (!drag) {
        if (measuring()) {
          canvas.style.cursor = 'crosshair';
          if (measure.length === 1) { draw(); if (o.onMeasure) o.onMeasure(Math.hypot(x - measure[0][0], z - measure[0][1])); }
          return;
        }
        const h = hitTest(p);
        if (!same(h, hover)) { hover = h; draw(); }
        canvas.style.cursor = h ? 'move' : o.tool() === 'move' ? 'grab' : 'crosshair';
        return;
      }
      const dx = p[0] - drag.start[0], dy = p[1] - drag.start[1];
      if (!drag.moved && Math.hypot(dx, dy) < 4) return;
      drag.moved = true;
      if (drag.hit) {
        o.onMove(drag.hit, round(Math.min(size(), Math.max(0, x))), round(Math.min(size(), Math.max(0, z))), false);
      } else {
        view.cx = drag.cx - dx / view.scale;
        view.cz = drag.cz + dy / view.scale;
        canvas.style.cursor = 'grabbing';
      }
      draw();
    });
    const end = (e) => {
      if (!drag) return;
      const d = drag;
      drag = null;
      const p = local(e);
      const [x, z] = toWorld(p[0], p[1]);
      if (d.hit && d.moved) o.onMove(d.hit, round(Math.min(size(), Math.max(0, x))), round(Math.min(size(), Math.max(0, z))), true);
      else if (!d.hit && !d.moved && measuring()) {
        measure = measure.length === 1 ? [measure[0], [x, z]] : [[x, z]];
        if (o.onMeasure) o.onMeasure(measure.length === 2 ? Math.hypot(measure[1][0] - measure[0][0], measure[1][1] - measure[0][1]) : null);
      } else if (!d.hit && !d.moved) {
        if (o.tool() !== 'move' && x >= 0 && z >= 0 && x <= size() && z <= size()) o.onPlace(round(x), round(z));
        else if (selected) { selected = null; o.onSelect(null); }
      }
      draw();
    };
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', () => { drag = null; draw(); });
    canvas.addEventListener('pointerleave', () => { if (hover) { hover = null; draw(); } });
    canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      const p = local(e);
      const [wx, wz] = toWorld(p[0], p[1]);
      const k = Math.pow(1.0015, -e.deltaY);
      view.scale = Math.min(6, Math.max(minScale(), view.scale * k));
      // keep the point under the mouse where it was
      view.cx = wx - (p[0] - W / 2) / view.scale;
      view.cz = wz + (p[1] - H / 2) / view.scale;
      draw();
    }, { passive: false });
    canvas.addEventListener('keydown', (e) => {
      const pan = 60 / view.scale;
      if ((e.key === 'Delete' || e.key === 'Backspace') && selected) { e.preventDefault(); o.onDelete(selected); selected = null; }
      else if (e.key === '+' || e.key === '=') view.scale = Math.min(6, view.scale * 1.25);
      else if (e.key === '-') view.scale = Math.max(minScale(), view.scale / 1.25);
      else if (e.key === 'ArrowLeft') view.cx -= pan;
      else if (e.key === 'ArrowRight') view.cx += pan;
      else if (e.key === 'ArrowUp') view.cz += pan;
      else if (e.key === 'ArrowDown') view.cz -= pan;
      else if (e.key === 'Escape') { selected = null; measure = []; o.onSelect(null); if (o.onMeasure) o.onMeasure(null); }
      else if ((e.key === 'q' || e.key === 'Q' || e.key === 'e' || e.key === 'E') && selected && o.onRotate && !e.ctrlKey && !e.metaKey) {
        // Q turns left, E turns right: 15 degrees, or 1 with Shift
        o.onRotate(selected, (e.key.toLowerCase() === 'q' ? -1 : 1) * (e.shiftKey ? 1 : 15));
      } else if ((e.key === 'd' || e.key === 'D') && (e.ctrlKey || e.metaKey) && selected && o.onDuplicate) o.onDuplicate(selected);
      else return;
      e.preventDefault();
      draw();
    });

    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => resize()) : null;
    if (ro) ro.observe(canvas);
    resize();
    return {
      draw,
      fit,
      select(m) { selected = m; draw(); },
      setImage(img) { o.image = img; draw(); },
      zoomTo(x, z, scale) { view.cx = x; view.cz = z; if (scale) view.scale = scale; draw(); },
      clearMeasure() { measure = []; draw(); },
      destroy() { if (ro) ro.disconnect(); },
    };
  }

  // A picture of the whole map per map name, kept in the browser's IndexedDB (it can be several MB).
  const DB = 'dzmm-maps';
  function db() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(DB, 1);
      req.onupgradeneeded = () => req.result.createObjectStore('pictures');
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  async function savePicture(id, blob) {
    const d = await db();
    await new Promise((resolve, reject) => {
      const tx = d.transaction('pictures', 'readwrite');
      if (blob) tx.objectStore('pictures').put(blob, id); else tx.objectStore('pictures').delete(id);
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
    });
  }
  async function loadPicture(id) {
    try {
      const d = await db();
      const blob = await new Promise((resolve, reject) => {
        const req = d.transaction('pictures').objectStore('pictures').get(id);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => reject(req.error);
      });
      return blob ? toImage(blob) : null;
    } catch (e) { return null; }
  }
  function toImage(blob) {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = URL.createObjectURL(blob);
    });
  }

  root.DZMap = { mount, savePicture, loadPicture, toImage };
})(window);
