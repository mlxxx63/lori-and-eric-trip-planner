'use client';

import { CalendarDays, House, Info, MessageCircle, Plane, BedDouble } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ChatPanel } from '@/components/chat/ChatPanel';
import { GIFT } from '@/config';
import { boot, useStore } from '@/lib/store';
import { TextSize } from './TextSize';
import { Toast } from './Toast';
import styles from './shell.module.css';

const LINKS = [
  { href: '/', label: 'Home', icon: House, phone: true },
  { href: '/plan', label: 'Our days', icon: CalendarDays, phone: true },
  { href: '/flights', label: 'Flights', icon: Plane, phone: true },
  { href: '/stay', label: 'Stays', icon: BedDouble, phone: true },
  { href: '/good-to-know', label: 'Good to know', icon: Info, phone: false },
];

export function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const [chat, setChat] = useState(false);
  const trip = useStore('trip');
  useEffect(boot, []);

  useEffect(() => {
    if (process.env.NODE_ENV === 'production' && 'serviceWorker' in navigator) void navigator.serviceWorker.register('/sw.js').catch(() => {});
  }, []);

  // Any page can open the helper with <a href="#ask">
  useEffect(() => {
    const open = () => {
      if (location.hash !== '#ask') return;
      history.replaceState(null, '', location.pathname + location.search);
      setChat(true);
    };
    open();
    window.addEventListener('hashchange', open);
    return () => window.removeEventListener('hashchange', open);
  }, []);

  if (path === '/print') return children;
  const current = (href: string) => (href === '/' ? path === '/' : path.startsWith(href)) ? 'page' : undefined;

  return (
    <>
      <a href="#main" className="skip">Skip to the page</a>
      <header className={`on-cloth ${styles.header}`}>
        <div className={`page ${styles.bar}`}>
          <Link href="/" className={styles.name}>{GIFT.names}</Link>
          <nav aria-label="Main" className={styles.links}>
            {LINKS.slice(1).map((l) => (
              <Link key={l.href} href={l.href} aria-current={current(l.href)}>{l.label}</Link>
            ))}
          </nav>
          <TextSize />
          <button className={`btn small ${styles.ask}`} onClick={() => setChat(true)} aria-haspopup="dialog">
            <MessageCircle size={20} aria-hidden="true" /> Ask a question
          </button>
        </div>
      </header>

      <main id="main" className={styles.main}>{children}</main>
      <footer className={`page ${styles.footer}`}>
        <Link href="/good-to-know">Good to know</Link>
        <Link href="/share">Share the trip</Link>
        <Link href="/credits">Photos and sources</Link>
      </footer>

      <nav aria-label="Main" className={styles.tabs}>
        {LINKS.filter((l) => l.phone).map(({ href, label, icon: Icon }) => (
          <Link key={href} href={href} aria-current={current(href)}>
            <Icon aria-hidden="true" />
            {label}
          </Link>
        ))}
        <button onClick={() => setChat(true)} aria-haspopup="dialog">
          <MessageCircle aria-hidden="true" />
          Ask
        </button>
      </nav>

      <ChatPanel open={chat} onClose={() => setChat(false)} key={trip?.id ?? 'none'} />
      <Toast />
    </>
  );
}
