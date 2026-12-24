'use client';

import { Undo2, X } from 'lucide-react';
import { useEffect } from 'react';
import { dismiss, useStore } from '@/lib/store';
import styles from './shell.module.css';

/** Says what just happened and offers a way back. Stays long enough to read without hurrying. */
export function Toast() {
  const notice = useStore('notice');
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(dismiss, 9000 + notice.text.length * 40);
    return () => clearTimeout(timer);
  }, [notice]);

  return (
    <div className={styles.toastArea} role="status">
      {notice && (
        <div className={`${styles.toast} on-cloth`} key={notice.id}>
          <p>{notice.text}</p>
          {notice.undo && (
            <button
              className="btn small quiet"
              onClick={() => {
                notice.undo!();
                dismiss();
              }}
            >
              <Undo2 size={18} aria-hidden="true" /> Undo
            </button>
          )}
          <button className={styles.close} onClick={dismiss} aria-label="Close this message"><X size={20} aria-hidden="true" /></button>
        </div>
      )}
    </div>
  );
}
