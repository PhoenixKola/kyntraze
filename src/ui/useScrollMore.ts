import { useEffect, type RefObject } from 'react';

/** Marks a scroll region with data-more="1" while content remains below the fold, so CSS can show a fade / affordance only when there is something to scroll to. */
export function useScrollMore(ref: RefObject<HTMLElement | null>, deps: unknown[] = []) {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const check = () => {
      el.dataset.more = el.scrollHeight - el.scrollTop - el.clientHeight > 4 ? '1' : '0';
    };
    check();
    el.addEventListener('scroll', check, { passive: true });
    const ro = new ResizeObserver(check);
    ro.observe(el);
    for (const c of el.children) ro.observe(c);
    const mo = new MutationObserver(check);
    mo.observe(el, { childList: true, subtree: true });
    return () => {
      el.removeEventListener('scroll', check);
      ro.disconnect();
      mo.disconnect();
    };
    // biome-ignore lint/correctness/useExhaustiveDependencies: the caller owns the list
  }, deps);
}
