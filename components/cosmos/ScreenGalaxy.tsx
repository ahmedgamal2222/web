'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import type { GalaxyData, GalaxyStar } from '@/lib/types';

interface ScreenGalaxyProps {
  data: GalaxyData;
  highlightStarId?: number;
  focusStarId?: number;
}

type Particle = {
  x: number;
  y: number;
  z: number;
  size: number;
  alpha: number;
  color: string;
  phase: number;
};

const STAR_COLORS = ['#a798ef', '#71d5cf', '#e4bf75', '#db9fce', '#8cbff1'];

function shortName(star: GalaxyStar) {
  const name = (star.name_ar || star.name || 'مؤسسة').trim();
  return name.length > 24 ? `${name.slice(0, 23).trim()}…` : name;
}

export default function ScreenGalaxy({ data, highlightStarId, focusStarId }: ScreenGalaxyProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const nodesRef = useRef<HTMLDivElement>(null);
  const zoomValueRef = useRef<HTMLElement>(null);
  const focusIdRef = useRef<number | undefined>(focusStarId);
  const highlightIdRef = useRef<number | undefined>(highlightStarId);

  const stars = useMemo(() => data.stars || [], [data.stars]);

  // Keep refs in sync without rebuilding the whole engine (smooth focus toggle)
  useEffect(() => { focusIdRef.current = focusStarId; }, [focusStarId]);
  useEffect(() => { highlightIdRef.current = highlightStarId; }, [highlightStarId]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const nodes = nodesRef.current;
    if (!canvas || !nodes) return;

    const context = canvas.getContext('2d', { alpha: false });
    if (!context) return;

    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const particles: Particle[] = [];
    let seed = 54821;
    const random = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    const gaussian = () =>
      Math.sqrt(-2 * Math.log(Math.max(0.00001, random()))) * Math.cos(Math.PI * 2 * random());

    for (let i = 0; i < 5600; i += 1) {
      const bulge = i < 1300;
      const radius = bulge
        ? Math.pow(random(), 1.85) * 150
        : 20 + Math.pow(random(), 0.76) * 450;
      const arm = Math.floor(random() * 4);
      const angle = bulge
        ? random() * Math.PI * 2
        : arm * Math.PI / 2 + radius * 0.015 + gaussian() * (0.065 + 0.1 * radius / 450);
      particles.push({
        x: Math.cos(angle) * radius,
        y: Math.sin(angle) * radius,
        z: gaussian() * (bulge ? Math.min(12, radius * 0.23) : 6 + 11 * radius / 450),
        size: random() < 0.025 ? 1.5 + random() * 1.2 : 0.35 + random() * 0.8,
        alpha: bulge ? 0.2 + random() * 0.5 : 0.12 + random() * 0.52,
        color: bulge
          ? '245,233,219'
          : ['184,194,216', '161,186,211', '223,222,233', '225,208,177'][Math.floor(random() * 4)],
        phase: random() * Math.PI * 2,
      });
    }

    // Static background starfield (matches reference galaxy.js)
    const bgStars: { x: number; y: number; r: number; a: number }[] = [];
    for (let i = 0; i < 550; i += 1) {
      bgStars.push({
        x: random(),
        y: random(),
        r: random() < 0.03 ? 1.3 : 0.3 + random() * 0.6,
        a: 0.08 + random() * 0.38,
      });
    }
    let starfield: HTMLCanvasElement | null = null;
    const buildStarfield = (w: number, h: number) => {
      const field = document.createElement('canvas');
      field.width = w;
      field.height = h;
      const sctx = field.getContext('2d');
      if (!sctx) return field;
      sctx.fillStyle = '#05070b';
      sctx.fillRect(0, 0, w, h);
      for (const s of bgStars) {
        sctx.fillStyle = `rgba(200,199,226,${s.a})`;
        sctx.beginPath();
        sctx.arc(s.x * w, s.y * h, s.r, 0, Math.PI * 2);
        sctx.fill();
        if (s.r > 1) {
          const g = sctx.createRadialGradient(s.x * w, s.y * h, 0, s.x * w, s.y * h, 10);
          g.addColorStop(0, '#bdadee22');
          g.addColorStop(1, '#bdadee00');
          sctx.fillStyle = g;
          sctx.fillRect(s.x * w - 10, s.y * h - 10, 20, 20);
        }
      }
      return field;
    };

    const positions = new Map<number, { x: number; y: number; z: number }>();
    stars.forEach((star, index) => {
      const angle = index * 2.399963 + 0.5;
      const radius = 165 + (index % 5) * 49;
      positions.set(star.id, {
        x: Math.cos(angle) * radius,
        y: Math.sin(angle) * radius,
        z: (index % 3 - 1) * 16,
      });
    });

    nodes.replaceChildren();
    const nodeElements = new Map<number, HTMLDivElement>();
    stars.forEach((star, index) => {
      const node = document.createElement('div');
      node.className = 'screen-cosmos-node';
      node.style.setProperty('--node-color', STAR_COLORS[index % STAR_COLORS.length]);
      node.setAttribute('aria-label', shortName(star));
      node.innerHTML = '<span class="screen-cosmos-ring"></span><span class="screen-cosmos-core"></span><span class="screen-cosmos-name"></span>';
      const label = node.querySelector('.screen-cosmos-name') as HTMLSpanElement;
      label.textContent = shortName(star);
      nodes.appendChild(node);
      nodeElements.set(star.id, node);
    });

    let width = 0;
    let height = 0;
    let dpr = 1;
    let scale = 1;
    let centerX = 0;
    let centerY = 0;
    let yaw = -0.28;
    let targetPitch = 1.06;
    let zoom = focusIdRef.current ? 1.7 : 1;
    let targetZoom = zoom;
    let panX = 0;
    let panY = 0;
    let motion = true;
    let userZoomed = false;
    let lastFocusId: number | undefined = focusIdRef.current;
    let lastZoomShown = -1;
    let elapsed = 0;
    let lastFrame = 0;
    let frame = 0;
    let stopped = false;

    const roll = -0.29;
    const cosineRoll = Math.cos(roll);
    const sineRoll = Math.sin(roll);

    const glow = (x: number, y: number, radius: number, rgb: string, strength: number) => {
      const gradient = context.createRadialGradient(x, y, 0, x, y, radius);
      gradient.addColorStop(0, `rgba(${rgb},${0.18 * strength})`);
      gradient.addColorStop(0.35, `rgba(${rgb},${0.06 * strength})`);
      gradient.addColorStop(1, `rgba(${rgb},0)`);
      context.fillStyle = gradient;
      context.fillRect(x - radius, y - radius, radius * 2, radius * 2);
    };

    const project = (x: number, y: number, z: number) => {
      const cosineYaw = Math.cos(yaw);
      const sineYaw = Math.sin(yaw);
      const xx = x * cosineYaw - y * sineYaw;
      const yy = x * sineYaw + y * cosineYaw;
      const projectedY = yy * Math.cos(targetPitch) - z * Math.sin(targetPitch);
      const depth = 1450 / (1450 + yy * Math.sin(targetPitch) + z * Math.cos(targetPitch));
      return {
        x: centerX + panX + (xx * cosineRoll - projectedY * sineRoll) * scale * zoom * depth,
        y: centerY + panY + (xx * sineRoll + projectedY * cosineRoll) * scale * zoom * depth,
        depth,
      };
    };

    const draw = (time: number) => {
      if (stopped) return;
      frame = requestAnimationFrame(draw);
      if (time - lastFrame < 32) return;
      const delta = Math.min(60, time - (lastFrame || time));
      lastFrame = time;

      const focusId = focusIdRef.current;
      const highlightId = highlightIdRef.current;
      const selectedId = focusId ?? highlightId;
      const focusPosition = (focusId != null && Number.isFinite(focusId)) ? positions.get(focusId) : undefined;

      // On every location-button toggle, re-apply the automatic focus zoom
      if (focusId !== lastFocusId) {
        lastFocusId = focusId;
        userZoomed = false;
      }

      // Desired zoom: zoomed-in when focusing a location, otherwise user/base level
      if (!userZoomed) targetZoom = focusPosition ? 1.7 : 1;
      // Smoothly ease zoom toward its target (professional transition, no jump)
      if (Math.abs(targetZoom - zoom) > 0.0005) zoom += (targetZoom - zoom) * 0.12;

      if (!reduceMotion && motion) {
        elapsed += delta;
        if (!focusPosition) yaw += delta * 0.000018;
      }
      const shown = Math.round(zoom * 100);
      if (shown !== lastZoomShown && zoomValueRef.current) {
        zoomValueRef.current.textContent = `${shown}%`;
        lastZoomShown = shown;
      }

      context.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (starfield) context.drawImage(starfield, 0, 0, width, height);
      else { context.fillStyle = '#05070b'; context.fillRect(0, 0, width, height); }

      // Ease the camera: centre the focused institution, or return to origin
      if (focusPosition) {
        const fp = project(focusPosition.x, focusPosition.y, focusPosition.z);
        panX += (width * 0.5 - fp.x) * 0.12;
        panY += (height * 0.5 - fp.y) * 0.12;
      } else if (!userZoomed && (Math.abs(panX) > 0.5 || Math.abs(panY) > 0.5)) {
        panX += (0 - panX) * 0.12;
        panY += (0 - panY) * 0.12;
      }

      const center = project(0, 0, 0);
      glow(center.x, center.y, 330 * scale, '105,75,162', 0.9);
      glow(center.x, center.y, 115 * scale, '227,194,160', 1.35);
      context.globalCompositeOperation = 'lighter';
      for (const particle of particles) {
        const point = project(particle.x, particle.y, particle.z);
        if (point.x < 0 || point.x > width || point.y < 0 || point.y > height) continue;
        const alpha = Math.min(1, particle.alpha * 1.28) * (0.9 + 0.1 * Math.sin(elapsed * 0.0004 + particle.phase));
        context.fillStyle = `rgba(${particle.color},${alpha})`;
        const size = Math.max(0.4, particle.size * scale * point.depth);
        context.fillRect(point.x, point.y, size, size);
      }
      context.globalCompositeOperation = 'source-over';

      for (const link of data.links || []) {
        const from = positions.get(link.from);
        const to = positions.get(link.to);
        if (!from || !to) continue;
        const a = project(from.x, from.y, from.z);
        const b = project(to.x, to.y, to.z);
        const active = selectedId === link.from || selectedId === link.to;
        context.beginPath();
        context.moveTo(a.x, a.y);
        context.quadraticCurveTo((a.x + b.x) / 2, (a.y + b.y) / 2 - (active ? 18 : 7), b.x, b.y);
        context.strokeStyle = active ? 'rgba(177,158,226,.46)' : 'rgba(147,130,181,.075)';
        context.lineWidth = active ? 0.8 : 0.45;
        context.stroke();
      }

      stars.forEach((star) => {
        const world = positions.get(star.id);
        const element = nodeElements.get(star.id);
        if (!world || !element) return;
        const point = project(world.x, world.y, world.z);
        element.style.transform = `translate3d(${point.x - 15}px,${point.y - 15}px,0)`;
        element.classList.toggle('is-selected', star.id === selectedId);
        element.classList.toggle('is-featured', star.id === highlightId || star.id === selectedId);
        element.classList.toggle('is-outside', point.x < 8 || point.x > width - 8 || point.y < 32 || point.y > height - 24);
      });
    };

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      width = Math.max(1, rect.width);
      height = Math.max(1, rect.height);
      dpr = Math.min(window.devicePixelRatio || 1, 1.6);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      scale = Math.min(width * 0.92, height * 1.08) / 950;
      centerX = width * 0.5;
      centerY = height * 0.51;
      starfield = buildStarfield(Math.round(width), Math.round(height));
    };

    const pointers = new Map<number, { x: number; y: number }>();
    let dragStart: { x: number; y: number; yaw: number; pitch: number } | null = null;
    let pinchStart: { distance: number; zoom: number } | null = null;
    const pointerDown = (event: PointerEvent) => {
      if (event.button !== 0) return;
      canvas.setPointerCapture(event.pointerId);
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (pointers.size === 1) dragStart = { x: event.clientX, y: event.clientY, yaw, pitch: targetPitch };
      if (pointers.size === 2) {
        const values = [...pointers.values()];
        pinchStart = { distance: Math.hypot(values[0].x - values[1].x, values[0].y - values[1].y), zoom };
      }
    };
    const pointerMove = (event: PointerEvent) => {
      if (!pointers.has(event.pointerId)) return;
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (pointers.size === 2 && pinchStart) {
        const values = [...pointers.values()];
        const distance = Math.hypot(values[0].x - values[1].x, values[0].y - values[1].y);
        targetZoom = Math.max(0.65, Math.min(2.8, pinchStart.zoom * distance / pinchStart.distance));
        userZoomed = true;
      } else if (pointers.size === 1 && dragStart) {
        yaw = dragStart.yaw + (event.clientX - dragStart.x) * 0.004;
        targetPitch = Math.max(0.5, Math.min(1.38, dragStart.pitch + (event.clientY - dragStart.y) * 0.0025));
      }
    };
    const pointerUp = (event: PointerEvent) => {
      pointers.delete(event.pointerId);
      if (pointers.size === 1) {
        const point = [...pointers.values()][0];
        dragStart = { ...point, yaw, pitch: targetPitch };
      } else if (!pointers.size) {
        dragStart = null;
        pinchStart = null;
      }
    };
    const wheel = (event: WheelEvent) => {
      event.preventDefault();
      targetZoom = Math.max(0.65, Math.min(2.8, targetZoom * Math.exp(-event.deltaY * 0.0012)));
      userZoomed = true;
    };
    canvas.addEventListener('pointerdown', pointerDown);
    canvas.addEventListener('pointermove', pointerMove);
    canvas.addEventListener('pointerup', pointerUp);
    canvas.addEventListener('pointercancel', pointerUp);
    canvas.addEventListener('wheel', wheel, { passive: false });
    const control = (event: Event) => {
      const action = (event as CustomEvent<string>).detail;
      if (action === 'in') { targetZoom = Math.min(2.8, targetZoom + 0.2); userZoomed = true; }
      if (action === 'out') { targetZoom = Math.max(0.65, targetZoom - 0.2); userZoomed = true; }
      if (action === 'motion') {
        motion = !motion;
        canvas.ownerDocument.dispatchEvent(new CustomEvent('screen-galaxy-motion', { detail: motion }));
      }
      if (action === 'reset') {
        yaw = -0.28;
        targetPitch = 1.06;
        targetZoom = 1;
        userZoomed = false;
        panX = 0;
        panY = 0;
      }
    };
    canvas.ownerDocument.addEventListener('screen-galaxy-control', control);

    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    resize();
    frame = requestAnimationFrame(draw);

    return () => {
      stopped = true;
      cancelAnimationFrame(frame);
      observer.disconnect();
      canvas.removeEventListener('pointerdown', pointerDown);
      canvas.removeEventListener('pointermove', pointerMove);
      canvas.removeEventListener('pointerup', pointerUp);
      canvas.removeEventListener('pointercancel', pointerUp);
      canvas.removeEventListener('wheel', wheel);
      canvas.ownerDocument.removeEventListener('screen-galaxy-control', control);
      nodes.replaceChildren();
    };
  }, [data.links, stars]);

  return (
    <div className="screen-cosmos" aria-label="مجرة المؤسسات الحضارية">
      <canvas ref={canvasRef} aria-hidden="true" />
      <div className="screen-cosmos-vignette" aria-hidden="true" />
      <div ref={nodesRef} className="screen-cosmos-nodes" aria-hidden="true" />
      <div className="screen-cosmos-caption"><span>✧</span><strong>المجرة الحضارية</strong></div>
      <ScreenGalaxyControls zoomValueRef={zoomValueRef} />
    </div>
  );
}

function ScreenGalaxyControls({ zoomValueRef }: { zoomValueRef: React.RefObject<HTMLElement | null> }) {
  const [moving, setMoving] = useState(true);
  useEffect(() => {
    const onMotion = (e: Event) => setMoving(!!(e as CustomEvent<boolean>).detail);
    document.addEventListener('screen-galaxy-motion', onMotion);
    return () => document.removeEventListener('screen-galaxy-motion', onMotion);
  }, []);
  const fire = (detail: string) => document.dispatchEvent(new CustomEvent('screen-galaxy-control', { detail }));
  return (
    <div className="screen-cosmos-controls" role="group" aria-label="التحكم في المشهد">
      <button type="button" onClick={() => fire('out')} aria-label="تصغير المجرة">−</button>
      <output className="screen-cosmos-zoom" aria-label="نسبة التقريب"><span ref={zoomValueRef}>100%</span></output>
      <button type="button" onClick={() => fire('in')} aria-label="تكبير المجرة">+</button>
      <span className="screen-cosmos-divider" />
      <button type="button" onClick={() => fire('reset')} aria-label="المشهد الكامل" title="المشهد الكامل">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5"/><circle cx="12" cy="12" r="2"/></svg>
      </button>
      <button type="button" onClick={() => fire('motion')} aria-label={moving ? 'إيقاف الحركة' : 'تشغيل الحركة'} aria-pressed={!moving} title={moving ? 'إيقاف الحركة' : 'تشغيل الحركة'}>
        {moving ? 'Ⅱ' : '▷'}
      </button>
    </div>
  );
}
