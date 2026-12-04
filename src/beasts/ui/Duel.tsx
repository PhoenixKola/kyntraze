/** Friend Duel placeholder, replaced by the real lobby in the duel milestone. */
import type { Journal } from '../core/progress';
import { Btn, Panel } from './kit';
export function Duel({ onExit }: { journal: Journal | null; onExit: () => void }) {
  return <main className="bs-duel" data-testid="bs-duel"><header className="bs-screen-h"><h2>Friend Duel</h2><Btn v="quiet" onClick={onExit} data-pad-cancel>Back</Btn></header><Panel title="Coming together"><p>Private friend duels are being finished.</p></Panel></main>;
}
