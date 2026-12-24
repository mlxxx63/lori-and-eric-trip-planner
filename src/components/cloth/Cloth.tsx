'use client';

import { useEffect, useRef } from 'react';
import type { Scene } from './art';
import { ClothRenderer, type Season, type View } from './renderer';
import styles from './cloth.module.css';

interface Props {
  order: Scene[];
  focus: Scene | null;
  season: Season;
  artShare?: number;
  river?: number;
  clearTop?: number;
  words?: { right: number; bottom: number };
  /** Let the dye run in once when the cloth first appears. */
  reveal?: boolean;
}

const NO_WORDS = { right: 0, bottom: 0 };

export function Cloth({ order, focus, season, artShare = 0.4, river = 90, clearTop = 0, words = NO_WORDS, reveal = false }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const renderer = useRef<ClothRenderer | null>(null);
  const view: View = { order, focus, season, artShare, river, clearTop, words };
  const latest = useRef(view);
  latest.current = view;

  useEffect(() => {
    const el = canvas.current!;
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
    let r: ClothRenderer;
    const start = () => {
      r?.destroy();
      r = new ClothRenderer(el, latest.current, calm.matches, reveal);
      renderer.current = r;
      r.resize();
    };
    start();

    const size = new ResizeObserver(() => r.resize());
    size.observe(el);
    const seen = new IntersectionObserver(([e]) => r.setOnScreen(e.isIntersecting));
    seen.observe(el);
    const shown = () => r.setOnScreen(!document.hidden);
    document.addEventListener('visibilitychange', shown);
    calm.addEventListener('change', start);
    const band = el.parentElement!;
    const move = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      const box = el.getBoundingClientRect();
      r.nudge(e.clientX - box.left, e.clientY - box.top);
    };
    const tap = (e: PointerEvent) => {
      const box = el.getBoundingClientRect();
      for (let i = 0; i < 4; i++) r.nudge(e.clientX - box.left, e.clientY - box.top);
    };
    band.addEventListener('pointermove', move, { passive: true });
    band.addEventListener('pointerdown', tap, { passive: true });
    return () => {
      size.disconnect();
      seen.disconnect();
      document.removeEventListener('visibilitychange', shown);
      calm.removeEventListener('change', start);
      band.removeEventListener('pointermove', move);
      band.removeEventListener('pointerdown', tap);
      r.destroy();
      renderer.current = null;
    };
  }, [reveal]);

  const key = `${order.join()}|${focus}|${season}|${artShare}|${river}|${Math.round(clearTop)}|${Math.round(words.right)}|${Math.round(words.bottom)}`;
  useEffect(() => {
    renderer.current?.update(latest.current);
  }, [key]);

  return <canvas ref={canvas} className={styles.cloth} aria-hidden="true" />;
}
