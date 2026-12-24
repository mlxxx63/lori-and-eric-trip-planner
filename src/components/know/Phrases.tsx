'use client';

import { Volume2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import styles from './know.module.css';

/** A voice that speaks the language, if this device has one. An English voice reading Hungarian would only mislead. */
function useVoice(speech: string) {
  const [voice, setVoice] = useState<SpeechSynthesisVoice | null>(null);
  useEffect(() => {
    if (!('speechSynthesis' in window)) return;
    const find = () => {
      const all = speechSynthesis.getVoices();
      const code = (v: SpeechSynthesisVoice) => v.lang.replace('_', '-');
      setVoice(all.find((v) => code(v) === speech) ?? all.find((v) => code(v).startsWith(speech.slice(0, 2))) ?? null);
    };
    find();
    speechSynthesis.addEventListener?.('voiceschanged', find);
    return () => speechSynthesis.removeEventListener?.('voiceschanged', find);
  }, [speech]);
  return voice;
}

export function Phrases({ language, speech, items }: { language: string; speech: string; items: { english: string; local: string; say: string }[] }) {
  const voice = useVoice(speech);
  const say = (text: string) => {
    const words = new SpeechSynthesisUtterance(text);
    words.voice = voice;
    words.lang = voice!.lang;
    words.rate = 0.82;
    speechSynthesis.cancel();
    speechSynthesis.speak(words);
  };
  return (
    <>
      <h3 id="words">A few words of {language}</h3>
      <ul className={styles.phrases}>
        {items.map((p) => (
          <li key={p.english}>
            <span>{p.english}</span>
            <strong lang={speech}>{p.local}</strong>
            <span className={styles.say}>{p.say}</span>
            {voice && (
              <button onClick={() => say(p.local)} aria-label={`Hear ${p.english} in ${language}`}>
                <Volume2 size={22} aria-hidden="true" />
              </button>
            )}
          </li>
        ))}
      </ul>
    </>
  );
}
