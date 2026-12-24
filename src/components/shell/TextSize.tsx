'use client';

import { useSyncExternalStore } from 'react';
import styles from './shell.module.css';

const SIZES = [
  { id: 'normal', say: 'Normal text' },
  { id: 'large', say: 'Larger text' },
  { id: 'largest', say: 'Largest text' },
];

const listeners = new Set<() => void>();
const read = () => document.documentElement.dataset.text ?? 'normal';

function choose(id: string) {
  document.documentElement.dataset.text = id;
  try {
    localStorage.setItem('text-size', id);
  } catch { /* the choice still holds until the page closes */ }
  listeners.forEach((l) => l());
}

export function TextSize() {
  const size = useSyncExternalStore((l) => (listeners.add(l), () => void listeners.delete(l)), read, () => 'normal');
  return (
    <div className={styles.sizes} role="group" aria-label="Text size">
      {SIZES.map((s, i) => (
        <button key={s.id} aria-pressed={size === s.id} aria-label={s.say} title={s.say} onClick={() => choose(s.id)} style={{ fontSize: `${15 + i * 4}px` }}>
          A
        </button>
      ))}
    </div>
  );
}
