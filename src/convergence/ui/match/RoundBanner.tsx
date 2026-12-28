import { cvArt } from '../kit';

const KIND: Record<string, 'win' | 'loss' | 'draw'> = { VICTORY: 'win', DEFEAT: 'loss', DRAW: 'draw' };
const SCENE = { win: 'outcome/win.webp', loss: 'outcome/loss.webp', draw: 'home/play.webp' };
/** The band across the board: a painted one when a round is decided, a slim one for everything announced before it. */
export function RoundBanner({ text, calm, loss }: { text: string; calm: boolean; loss: number }) {
  const kind = KIND[text],
    [kicker, name] = text.split(' · ');
  return (
    <div className={`cv-banner ${kind ?? 'call'} ${calm ? 'calm' : ''}`} data-testid="cv-banner" aria-hidden="true">
      <div className="cv-band">
        {kind && <img src={cvArt(SCENE[kind])} alt="" />}
        <p>
          {name && <small>{kicker}</small>}
          <strong data-text={name ?? kicker}>{name ?? kicker}</strong>
          {kind && <em>{loss > 0 ? `You lose ${loss} Integrity` : 'You keep your Integrity'}</em>}
        </p>
      </div>
    </div>
  );
}
