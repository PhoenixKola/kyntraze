/* P04 M4 card audit fixture (served by the dev server, never bundled): every Legends card definition as the real CardFace, at the given widths. */
import { createRoot } from 'react-dom/client';
import { CARD } from '../src/legends/content/cards';
import { CardFace } from '../src/legends/ui/Card';
import '../src/legends/legends.css';
import '../src/ui/fonts.css';
import '../src/ui/tokens.css';
import '../src/ui/themes.css';

export function mount(el: HTMLElement, widths: number[], ids?: string[]) {
  const all = ids ?? Object.keys(CARD);
  el.style.cssText =
    "display:flex;flex-wrap:wrap;align-items:flex-start;gap:10px;padding:10px;background:#05060f;width:1260px;box-sizing:border-box;color:#efe9dc;font-family:Bahnschrift,'Segoe UI',Arial,sans-serif";
  createRoot(el).render(
    <>
      {widths.flatMap(w =>
        all.map(id => (
          <div key={`${w}-${id}`} data-card={id} data-w={w} style={{ width: w, flex: 'none' }}>
            <CardFace card={id} />
          </div>
        )),
      )}
    </>,
  );
  return all.length;
}
