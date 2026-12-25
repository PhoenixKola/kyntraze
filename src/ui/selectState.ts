let closedAt = -1e9;
export const markSelectClosed = () => {
  closedAt = performance.now();
};
/** true for a moment after any drop-down closed, so a screen's own pad handler does not also act on the press that closed it */
export const selectJustClosed = () => performance.now() - closedAt < 150;

let typed = '',
  typedAt = 0;
/** type-ahead inside an open list: letters typed within a second build a prefix, and the first option from the focused one whose label starts with it takes focus */
export function typeAhead(items: HTMLElement[], current: number, key: string): boolean {
  if (key.length !== 1 || !/\S/.test(key)) return false;
  const now = performance.now();
  typed = now - typedAt > 1000 ? key.toLowerCase() : typed + key.toLowerCase();
  typedAt = now;
  const text = (el: HTMLElement) => (el.dataset.label ?? el.textContent ?? '').trim().toLowerCase();
  // the same letter pressed again cycles through the options that start with it
  const cycle = [...typed].every(c => c === typed[0]),
    want = cycle ? typed[0] : typed,
    from = cycle ? current + 1 : current;
  for (let k = 0; k < items.length; k++) {
    const el = items[(Math.max(0, from) + k) % items.length];
    if (text(el).startsWith(want)) {
      el.focus();
      return true;
    }
  }
  return true;
}
