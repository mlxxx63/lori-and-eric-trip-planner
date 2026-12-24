'use client';

import { ArrowUp, Check, ExternalLink, Plus, RotateCcw, Square, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { parseReply, type Segment } from '@/lib/chat/reply';
import { CITIES, findRef, isEvent, refTitle } from '@/lib/data';
import { formatDate, isSummer } from '@/lib/dates';
import { useMedia } from '@/lib/media';
import { formatCad } from '@/lib/money';
import { addItems, fromRef, useStore } from '@/lib/store';
import { runsOn, slotFor } from '@/lib/suggest';
import { buildDays, liveItems } from '@/lib/trip';
import type { Slot, Trip } from '@/lib/types';
import styles from './chat.module.css';

interface Message {
  role: 'user' | 'assistant';
  content: string;
}
type Trouble = 'not-configured' | 'budget-spent' | 'slow-down' | 'upstream' | 'offline';

const SAY: Record<Trouble, string> = {
  'not-configured': 'The helper isn’t switched on yet. Whoever gave you this trip still has to add its key.',
  'budget-spent': 'The helper has used up its allowance, so it can’t answer any more questions. Everything else still works.',
  'slow-down': 'That was a lot of questions at once. Give it a minute, then try again.',
  upstream: 'The helper couldn’t answer just now. Try again in a moment.',
  offline: 'You seem to be offline. The helper needs the internet, but your plan is saved on this device.',
};
const KEEP = 40;
const SAVED = 'chat';

function readSaved(): Message[] {
  try {
    const list: unknown = JSON.parse(localStorage.getItem(SAVED) ?? '[]');
    return Array.isArray(list) ? list.filter((m): m is Message => (m?.role === 'user' || m?.role === 'assistant') && typeof m.content === 'string') : [];
  } catch {
    return [];
  }
}

function starters(trip: Trip | null, viewing: string | null) {
  const day = trip && viewing ? buildDays(trip.route).find((d) => d.date === viewing) : null;
  const month = trip ? formatDate(trip.route.start, 'month').split(' ')[0] : 'March';
  if (day && day.kind !== 'fly-out' && day.kind !== 'fly-home') {
    const city = CITIES[day.city].name;
    const weekday = formatDate(day.date, 'weekday');
    return [`What’s a good way to spend ${weekday} evening in ${city}?`, `Where should we have lunch in ${city}, nothing fancy?`, `What’s easy on the knees in ${city}?`, `What if it rains on ${weekday}?`];
  }
  const cold = !trip || !isSummer(trip.route.start);
  return [
    trip ? `What should we pack for ${month}?` : 'Should we go in March or in July?',
    'How do we get from the airport into Budapest?',
    cold ? 'Which thermal bath should we try first?' : 'Where can we hear music outdoors?',
    'How does tipping work over there?',
  ];
}

export function ChatPanel({ open, onClose }: { open: boolean; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const log = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const stop = useRef<AbortController | null>(null);
  const trip = useStore('trip');
  const viewing = useStore('viewing');
  const wide = useMedia('(min-width: 861px)');
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [trouble, setTrouble] = useState<Trouble | null>(null);
  const shut = trouble === 'not-configured' || trouble === 'budget-spent';

  useEffect(() => setMessages(readSaved()), []);

  useEffect(() => {
    const el = dialog.current!;
    if (!open) {
      if (el.open) el.close();
      return;
    }
    // Beside the plan on a laptop, over everything on a phone
    if (!el.open) {
      if (wide) el.show();
      else el.showModal();
    }
    // On a phone the keyboard would cover the suggested questions
    if (wide) input.current?.focus({ preventScroll: true });
    log.current?.scrollTo({ top: log.current.scrollHeight });
    const ask = new AbortController();
    fetch('/api/chat', { signal: ask.signal })
      .then((r) => r.json())
      .then(({ ready, reason }: { ready: boolean; reason: Trouble | null }) => setTrouble((now) => (!ready && reason ? reason : now === 'not-configured' || now === 'budget-spent' ? null : now)))
      .catch(() => {});
    return () => ask.abort();
  }, [open, wide]);

  // Follow the answer as it arrives, unless they scrolled up to read something
  useEffect(() => {
    const el = log.current!;
    if (el.scrollHeight - el.scrollTop - el.clientHeight < 160) el.scrollTo({ top: el.scrollHeight });
  }, [messages, trouble]);

  const keep = (list: Message[]) => {
    try {
      localStorage.setItem(SAVED, JSON.stringify(list.slice(-KEEP)));
    } catch { /* the chat still works, it just starts fresh next time */ }
  };

  async function send(text: string) {
    const question = text.trim();
    if (!question || busy || shut) return;
    const history: Message[] = [...messages, { role: 'user', content: question }];
    setMessages(history);
    setDraft('');
    setTrouble(null);
    setBusy(true);
    requestAnimationFrame(() => log.current?.scrollTo({ top: log.current.scrollHeight }));
    const control = (stop.current = new AbortController());
    let answer = '';
    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        signal: control.signal,
        body: JSON.stringify({
          messages: history.slice(-KEEP),
          context: {
            date: viewing,
            route: trip && { start: trip.route.start, legs: trip.route.legs },
            items: trip ? liveItems(trip).map((i) => ({ date: i.date, slot: i.slot, title: i.title })) : [],
          },
        }),
      });
      if (!res.ok || !res.body) {
        const { error } = (await res.json().catch(() => ({}))) as { error?: Trouble };
        setTrouble(error && error in SAY ? error : 'upstream');
        // Give the question back so they don't have to type it again
        setMessages(messages);
        setDraft(question);
        return;
      }
      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        answer += value;
        setMessages([...history, { role: 'assistant', content: answer }]);
      }
    } catch {
      if (!control.signal.aborted && !answer) {
        setTrouble(navigator.onLine ? 'upstream' : 'offline');
        setMessages(messages);
        setDraft(question);
        return;
      }
    } finally {
      setBusy(false);
      if (answer) keep([...history, { role: 'assistant', content: answer }]);
    }
  }

  return (
    <dialog
      ref={dialog}
      className={styles.panel}
      aria-labelledby="chat-title"
      onClose={onClose}
      onKeyDown={(e) => e.key === 'Escape' && onClose()}
    >
      <div className={`on-cloth ${styles.top}`}>
        <h2 id="chat-title">Ask a question</h2>
        {messages.length > 0 && !busy && (
          <button className="btn small plain" onClick={() => { setMessages([]); keep([]); setTrouble((t) => (shut ? t : null)); }}>
            <RotateCcw size={18} aria-hidden="true" /> Start over
          </button>
        )}
        <button className={styles.close} onClick={onClose} aria-label="Close the helper"><X size={26} aria-hidden="true" /></button>
      </div>

      <div className={styles.log} ref={log} role="log" aria-busy={busy} tabIndex={0} aria-label="Questions and answers">
        {messages.length === 0 && (
          <div className={styles.hello}>
            <p>Ask me anything about Budapest, Vienna or Prague: what to see, where to eat, what things cost. I can put my suggestions straight into your plan.</p>
            {!shut && (
              <ul>
                {starters(trip, viewing).map((s) => <li key={s}><button onClick={() => void send(s)}>{s}</button></li>)}
              </ul>
            )}
          </div>
        )}
        {messages.map((m, i) =>
          m.role === 'user' ? (
            <p key={i} className={styles.question}>{m.content}</p>
          ) : (
            <Answer key={i} text={m.content} trip={trip} viewing={viewing} />
          ),
        )}
        {busy && messages.at(-1)?.role === 'user' && <p className={styles.thinking}>Thinking<span aria-hidden="true"><i /><i /><i /></span></p>}
        {trouble && <p className={styles.trouble} role="alert">{SAY[trouble]}</p>}
      </div>

      <form className={styles.form} onSubmit={(e) => { e.preventDefault(); void send(draft); }}>
        <label htmlFor="chat-input" className="sr-only">Your question</label>
        <textarea
          id="chat-input" ref={input} className="field" rows={1} maxLength={2000} disabled={shut} enterKeyHint="send"
          placeholder={shut ? 'Not available right now' : 'Type your question'}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing) return;
            e.preventDefault();
            void send(draft);
          }}
        />
        {busy ? (
          <button type="button" className="btn" onClick={() => stop.current?.abort()}><Square size={18} fill="currentColor" aria-hidden="true" /> Stop</button>
        ) : (
          <button className="btn" disabled={!draft.trim() || shut}><ArrowUp size={22} aria-hidden="true" /> Ask</button>
        )}
      </form>
      <p className={styles.fine}>It can get things wrong. Check hours and prices before you go.</p>
    </dialog>
  );
}

const known = (id: string) => !!findRef(id);

function Answer({ text, trip, viewing }: { text: string; trip: Trip | null; viewing: string | null }) {
  return (
    <div className={styles.answer}>
      {parseReply(text, known).map((s, i) =>
        s.type === 'text' ? (
          s.text.trim().split(/\n{2,}/).map((p, n) => <p key={`${i}-${n}`}>{p}</p>)
        ) : s.type === 'source' ? (
          <a key={i} className={styles.source} href={s.url} target="_blank" rel="noreferrer"><ExternalLink size={17} aria-hidden="true" /> {s.title}</a>
        ) : trip ? (
          <AddButton key={i} segment={s} trip={trip} viewing={viewing} />
        ) : null,
      )}
    </div>
  );
}

/**
 * Puts a suggestion on the day they are looking at, or keeps it for later when it belongs to another city.
 * An event goes on a day it is really on: the one they are looking at if that works, otherwise the first that does.
 */
function AddButton({ segment, trip, viewing }: { segment: Extract<Segment, { type: 'add' | 'idea' }>; trip: Trip; viewing: string | null }) {
  const ref = segment.type === 'add' ? findRef(segment.refId) : undefined;
  const title = ref ? refTitle(ref) : segment.type === 'idea' ? segment.title : '';
  const days = buildDays(trip.route);
  const viewed = days.filter((d) => d.date === viewing);
  const event = ref && isEvent(ref) ? ref : null;
  // Something found online for a set date goes on that date, or is kept for later if they are not there then.
  const on = segment.type === 'idea' ? segment.date : undefined;
  const day = (on ? days.filter((d) => d.date === on) : event ? [...viewed, ...days] : viewed)
    .find((d) => d.kind !== 'fly-out' && (!ref || ref.city === d.city) && (!event || runsOn(event, d.date)));
  const date = day?.date ?? '';
  const slot: Slot = ref ? slotFor(ref, date) : segment.type === 'idea' ? segment.slot : 'afternoon';
  const added = liveItems(trip).some((i) => (ref ? i.refId === ref.id : i.title === title));
  const where = date ? `${formatDate(date, 'weekday')} ${slot}` : 'your saved ideas';
  const cost = segment.type === 'idea' && segment.costCad ? `, about ${formatCad(segment.costCad)} for two` : '';

  if (added) return <p className={styles.done}><Check size={19} aria-hidden="true" /> {title} is in your plan</p>;
  return (
    <button
      className={styles.add}
      onClick={() => addItems([ref ? fromRef(ref, date, slot) : { date, slot, title, costCad: segment.type === 'idea' ? segment.costCad : null }], `“${title}” is ${date ? `on ${where}` : `in ${where}`}.`)}
    >
      <Plus size={22} aria-hidden="true" />
      <span><strong>{title}</strong>Add to {where}{cost}</span>
    </button>
  );
}
