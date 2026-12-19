/** The Trial: a real 1-vs-1 match (six rounds or elimination) against a scripted seat that plays by the same rules. Planning, locking, combat and the result are all driven by the pure core; this file only draws it and routes input (pointer, drag, keyboard). */
import { useEffect, useRef } from 'react';
import { RULES } from '../core/match';
import type { Settings } from '../save/save';

export const prepSeconds = (s: Settings) => (s.prepTimer === 'off' ? 0 : s.prepTimer === 'long' ? 90 : RULES.prepSeconds);



export function Modal({ title, onClose, children, wide = false, badge }: { title: string; onClose: () => void; children: React.ReactNode; wide?: boolean; badge?: 'pause' | 'leave' }) {
  const ref = useRef<HTMLDivElement>(null), prev = useRef<Element | null>(null);
  useEffect(() => { prev.current = document.activeElement; ref.current?.querySelector<HTMLElement>('[data-pad-default], button')?.focus(); ref.current?.scrollTo(0, 0); return () => { (prev.current as HTMLElement | null)?.focus?.(); }; }, []);
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.stopPropagation(); onClose(); }
      if (e.key === 'Tab') {
        const f = [...ref.current!.querySelectorAll<HTMLElement>('button:not([disabled]), [tabindex="0"], input')].filter(x => x.offsetParent);
        if (!f.length) return;
        const i = f.indexOf(document.activeElement as HTMLElement);
        if (e.shiftKey && i <= 0) {
          e.preventDefault();
          f[f.length - 1].focus();
        } else if (!e.shiftKey && i === f.length - 1) {
          e.preventDefault();
          f[0].focus();
        }
      }
    };
    window.addEventListener('keydown', k, true); return () => window.removeEventListener('keydown', k, true);
  }, [onClose]);
  return (
    <div
      className="cv-scrim"
      data-pad-root=""
      onPointerDown={e => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <section className={`cv-modal ${wide ? 'wide' : ''} ${badge ? `badged ${badge}` : ''}`} role="dialog" aria-modal="true" aria-label={title} ref={ref}>
        {badge && (
          <span className="cv-mbadge" aria-hidden>
            <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
              {badge === 'pause' ? (
                <>
                  <rect x="6.5" y="5" width="3.6" height="14" rx="1.2" fill="currentColor" />
                  <rect x="13.9" y="5" width="3.6" height="14" rx="1.2" fill="currentColor" />
                </>
              ) : (
                <>
                  <path d="M10 4.500H6.500A1.500 1.500 0 0 0 5 6v12a1.500 1.500 0 0 0 1.500 1.500H10" />
                  <path d="M14.500 8l4 4-4 4M18.500 12H9.500" />
                </>
              )}
            </svg>
          </span>
        )}
        <h2>{title}</h2>
        {children}
      </section>
    </div>
  );
}

