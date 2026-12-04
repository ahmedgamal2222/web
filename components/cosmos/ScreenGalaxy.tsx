'use client';

import { useEffect, useMemo, useRef } from 'react';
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

  const stars = useMemo(() => data.stars || [], [data.stars]);
  const selectedId = focusStarId ?? highlightStarId;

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
    let elapsed = 0;
    let lastFrame = 0;
    let frame = 0;
    let stopped = false;

    const selectedPosition = selectedId ? positions.get(selectedId) : undefined;
    const roll = -0.29;
    const cosineRoll = Math.cos(roll);
    const sineRoll = Math.sin(roll);
    const pitch = 1.06;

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
      const projectedY = yy * Math.cos(pitch) - z * Math.sin(pitch);
      const depth = 1450 / (1450 + yy * Math.sin(pitch) + z * Math.cos(pitch));
      return {
        x: centerX + (xx * cosineRoll - projectedY * sineRoll) * scale * depth,
        y: centerY + (xx * sineRoll + projectedY * cosineRoll) * scale * depth,
        depth,
      };
    };

    const draw = (time: number) => {
      if (stopped) return;
      frame = requestAnimationFrame(draw);
      if (time - lastFrame < 32) return;
      const delta = Math.min(60, time - (lastFrame || time));
      lastFrame = time;
      if (!reduceMotion) {
        elapsed += delta;
        yaw += delta * 0.000018;
      }

      context.setTransform(dpr, 0, 0, dpr, 0, 0);
      context.fillStyle = '#05070b';
      context.fillRect(0, 0, width, height);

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
        element.classList.toggle('is-featured', star.id === highlightStarId || star.id === selectedId);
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
      if (focusStarId && selectedPosition) {
        const focus = project(selectedPosition.x, selectedPosition.y, selectedPosition.z);
        centerX += width * 0.5 - focus.x;
        centerY += height * 0.5 - focus.y;
      }
    };

    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    resize();
    frame = requestAnimationFrame(draw);

    return () => {
      stopped = true;
      cancelAnimationFrame(frame);
      observer.disconnect();
      nodes.replaceChildren();
    };
  }, [data.links, focusStarId, highlightStarId, selectedId, stars]);

  return (
    <div className="screen-cosmos" aria-label="مجرة المؤسسات الحضارية">
      <canvas ref={canvasRef} aria-hidden="true" />
      <div className="screen-cosmos-vignette" aria-hidden="true" />
      <div ref={nodesRef} className="screen-cosmos-nodes" aria-hidden="true" />
      <div className="screen-cosmos-caption"><span>✧</span><strong>المجرة الحضارية</strong></div>
    </div>
  );
}
