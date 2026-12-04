import { ASSET_BASE } from '../assetBase';
import type { SaveV1 } from '../../sim/SaveSystem';
import { HintBar } from './Chrome';
import { MarksBadge } from './ProgressionScreen';
interface Props { onTactics?: () => void; onLegends?: () => void; onConvergence?: () => void; onBeasts?: () => void; onArena?: () => void; onArchives?: () => void; onPlay: () => void; onSettings: () => void; onProgress: () => void; save: SaveV1 }
const Crest = ({ name }: { name: string }) => <img className="t29-crest" src={`${ASSET_BASE}ui/icons/menu_${name}.png`} alt="" draggable={false}/>;
/** B29 title: one dominant action that leads into the Fracture Nexus, two quiet secondary actions, and a single compact lower row (marks and the expansion with the best run on the left, controls on the right). */
export function TitleScreen({ onTactics, onLegends, onConvergence, onBeasts, onArena, onArchives, onPlay, onSettings, onProgress, save }: Props) {
  return <main className="title-layout t29" data-testid="title-screen">
    <div className="title-art" aria-hidden="true"/>
    <div className="title-shade" aria-hidden="true"/>
    <div className="title-kai" aria-hidden="true"><span className="tk-spot"/><span className="tk-rays"/><span className="title-kai-glow"/><span className="tk-ring"/><span className="tk-ring r2"/><span className="title-kai-sprite"/><span className="tk-flare"/>{[0, 1, 2, 3, 4, 5].map(i => <i key={i} className="tk-shard" style={{ '--i': i } as React.CSSProperties}/>)}{[0, 1, 2, 3, 4, 5, 6, 7].map(i => <u key={i} className="tk-ember" style={{ '--i': i } as React.CSSProperties}/>)}</div>
    <div className="title-hudline"><span className="mark"><i className="logo-sigil" aria-hidden="true"/>K / F</span><div className="t29-util"><button type="button" className="t29-ubtn" onClick={onProgress} data-testid="archives-button"><Crest name="archives"/><span>Archives</span></button><button type="button" className="t29-ubtn" onClick={onSettings} data-testid="settings-button"><Crest name="settings"/><span>Settings</span></button><span className="b29-chip mute">v{typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : 'dev'}</span></div></div>
    <div className="title-content">
      <img className="logo-mark" src={`${import.meta.env.BASE_URL}ui/kit/logo-mark.webp`} alt="" draggable={false}/>
      <p className="eyebrow"><span className="orange-tick"/>WORLD STATE: UNSTABLE</p>
      <h1 className="game-logo"><span>KYNTRAZE</span><strong>FRACTURE<br/>RUSH</strong></h1>
      <p className="title-subtitle">MOVE FAST. BREAK THE HORDE. CHARGE THE FRACTURE.</p>
      <div className="title-buttons">
        <button className="t29-menu t29-main" onClick={onPlay} data-testid="play-button" data-pad-default data-pad-start><Crest name="enter"/><span><b>ENTER THE FRACTURE</b><small>Open the Fracture Nexus</small></span></button>
        {onTactics && <button className="t29-menu t29-sec t29-tactics" onClick={onTactics} data-testid="tactics-button"><Crest name="tactics"/><span><b>FRACTURE TACTICS</b><small>Turn-based story</small></span></button>}
        {onLegends && <button className="t29-menu t29-sec t29-tactics" onClick={onLegends} data-testid="legends-button"><Crest name="quest"/><span><b>FRACTURE LEGENDS</b><small>Card duels</small></span></button>}
        {onBeasts && <button className="t29-menu t29-sec t29-tactics" onClick={onBeasts} data-testid="beasts-button"><span className="t29-crest t29-beast-crest"><img src={`${ASSET_BASE}art/beasts/sp/cinderling.webp`} alt="" draggable={false}/></span><span><b>FRACTURE BEASTS</b><small>Creature RPG</small></span></button>}
        {onArena && <button className="t29-menu t29-sec t29-tactics" onClick={onArena} data-testid="arena-sport-button"><img className="t29-crest" src={`${ASSET_BASE}art/arena/crest/c0.webp`} alt="" draggable={false}/><span><b>FRACTURE ARENA</b><small>Arena sport</small></span></button>}
        {onConvergence && <button className="t29-menu t29-sec t29-tactics" onClick={onConvergence} data-testid="convergence-button"><img className="t29-crest" src={`${ASSET_BASE}art/convergence/ico/combat.webp`} alt="" draggable={false}/><span><b>FRACTURE CONVERGENCE</b><small>Auto-battler</small></span></button>}
      </div>
    </div>
    <footer className="t29-strip">
      <MarksBadge marks={save.meta.marks} crest={save.meta.crest}/>
      {onArchives && <button className="horizons-btn" onClick={onArchives} data-testid="horizons-button"><img src={`${ASSET_BASE}ui/icons/tab_codex.png`} alt="" draggable={false}/><span><b>SHATTERED HORIZONS</b><small className="t29-best">{save.best ? <>BEST <em>{save.best.score.toLocaleString()} PTS</em> · {save.best.kills} KILLS</> : 'NO RECORDED RUNS YET'}</small></span><i aria-hidden="true">›</i></button>}
      <HintBar hints={[{ key: 'ENTER', pad: 'A', label: 'SELECT' }, { key: 'TAB', pad: 'D-PAD', label: 'NAVIGATE' }]}/>
    </footer>
  </main>;
}
