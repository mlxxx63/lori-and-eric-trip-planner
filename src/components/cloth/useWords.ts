'use client';

import { useLayoutEffect, useState, type RefObject } from 'react';

export interface Space {
  right: number;
  bottom: number;
  height: number;
}

/** Where the words on a stretch of cloth end. The skyline takes what is left, so no building stands behind them. */
export function useWords(words: RefObject<HTMLElement | null>): Space | null {
  const [space, setSpace] = useState<Space | null>(null);
  useLayoutEffect(() => {
    const el = words.current!;
    const cloth = el.closest('.on-cloth')!;
    const watch = new ResizeObserver(() => {
      const w = el.getBoundingClientRect();
      const c = cloth.getBoundingClientRect();
      setSpace({ right: w.right - c.left, bottom: w.bottom - c.top, height: c.height });
    });
    watch.observe(el);
    watch.observe(cloth);
    return () => watch.disconnect();
  }, [words]);
  return space;
}
