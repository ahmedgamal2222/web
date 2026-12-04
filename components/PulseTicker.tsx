'use client';

import { useEffect, useRef } from 'react';

interface PulseTickerProps {
  items: string[];
  speed?: number; // pixels per second
}

// A gap-free marquee: measures the real content width and advances by a fixed
// pixels-per-second rate with rAF. Two identical halves loop seamlessly because
// the offset wraps exactly at one half's width — never empty, never jumpy.
export default function PulseTicker({ items, speed = 55 }: PulseTickerProps) {
  const trackRef = useRef<HTMLDivElement>(null);
  const halfRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const track = trackRef.current;
    const half = halfRef.current;
    if (!track || !half) return;

    let offset = 0;
    let last = 0;
    let raf = 0;
    let stopped = false;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const step = (now: number) => {
      if (stopped) return;
      raf = requestAnimationFrame(step);
      const dt = last ? Math.min(60, now - last) : 0;
      last = now;
      if (reduce) return;
      const halfWidth = half.offsetWidth;
      if (halfWidth <= 0) return;
      offset += (speed * dt) / 1000;
      if (offset >= halfWidth) offset -= halfWidth; // seamless wrap
      track.style.transform = `translateX(${-offset}px)`;
    };

    raf = requestAnimationFrame(step);
    const onVisible = () => { last = 0; };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      stopped = true;
      cancelAnimationFrame(raf);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [items, speed]);

  // Repeat items until a single half comfortably exceeds the viewport width,
  // so short content never leaves a gap.
  const unit: string[] = [];
  if (items.length) {
    while (unit.length < 16) unit.push(...items);
  }

  const Half = ({ aria }: { aria?: boolean }) => (
    <span className="pulse-ticker-half" ref={aria ? undefined : halfRef} aria-hidden={aria ? true : undefined}>
      {unit.map((text, i) => (
        <span key={i} className="pulse-ticker-item">
          {text}
          <span className="pulse-ticker-sep">◆</span>
        </span>
      ))}
    </span>
  );

  return (
    <div className="pulse-ticker-bar">
      <div className="pulse-ticker-label">نبض المجرة</div>
      <div className="pulse-ticker-track-wrap">
        <div className="pulse-ticker-track" ref={trackRef}>
          <Half />
          <Half aria />
        </div>
      </div>
    </div>
  );
}
