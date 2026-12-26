import { useEffect, useRef, useState } from 'react';

export type CopyState = 'idle' | 'copied' | 'failed';
export const COPY_LABEL: Record<CopyState, string> = { idle: 'Copy', copied: 'Copied', failed: 'Copy it by hand' };
/** Puts a text on the clipboard and says for a moment whether that worked; browsers may refuse it. */
export function useCopy(): [CopyState, (text: string) => void] {
  const [state, setState] = useState<CopyState>('idle'),
    timer = useRef(0);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const say = (s: CopyState) => {
    setState(s);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setState('idle'), 1800);
  };
  const copy = (text: string) => {
    // undefined on pages without https
    if (!navigator.clipboard) return say('failed');
    navigator.clipboard.writeText(text).then(
      () => say('copied'),
      () => say('failed'),
    );
  };
  return [state, copy];
}
