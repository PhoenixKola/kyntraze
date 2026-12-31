/** Fracture Beasts entry: home, new journey, the explorable realms, battles, party, journal and the story beats between them. Lazy-loaded; its own versioned journal; unmounting stops audio and listeners and leaves every other mode untouched. */
import '../styles';
import { useEvolution } from './root/useEvolution';
import { useSaves } from './root/useSaves';
import { WorldHud, WorldPause } from './root/WorldHud';
import { useJourney } from './root/useJourney';
import { useBattles } from './root/useBattles';
import { useTower } from './root/useTower';
import { useWorld } from './root/useWorld';
import { Credits } from './root/Credits';
import { story_chapter } from './root/shared';
import { systemReducedMotion } from '../../core/format';
import { ZONE_BY_ID } from '../content/campaign';
import { activeOf } from '../core/battle';
import * as story from '../content/story';
import { SPECIES_BY_ID } from '../content/species';
import { Battle } from './Battle';
import { MOOD_OF } from './battleDisplay';
import { Home } from './Home';
import { NewJourney } from './NewJourney';
import { World } from './World';
import { Party } from './Party';
import { JournalScreen } from './Journal';
import { Records } from './Records';
import { Sanctuary, Shop } from './Haven';
import { useRoam } from './root/useRoam';
import { Dialogue, EvolutionScene, OptionsPanel } from './Misc';
import { BattleResult } from './End';
import { Btn, Modal, bArt, creatureUrl } from './kit';
import { Ask } from '../../ui/Frame';
import { Duel } from './Duel';
import { TowerScreen } from './Tower';
import { goalOf } from './goal';

export default function BeastsRoot({ onExit, entry }: { onExit: () => void; entry?: string }) {
  const journey = useJourney({ entry });
  const {
    journal,
    note,
    setNote,
    toast,
    screen,
    unlockAll,
    enterWorld,
    announce,
    setConfirmNew,
    setScreen,
    recordsBack,
    setOpts,
    confirmNew,
    opts,
    edit,
    setEvo,
    evoDone,
    journalTab,
    journalBack,
    say,
    afterChange,
    jr,
    battle,
    dlg,
    menu,
    area,
    start,
    setDlg,
    result,
    setResult,
    evo,
    shop,
    setShop,
    sanct,
    setSanct,
    arrive,
    chapterCard,
  } = journey;

  const battles = useBattles({ journey });
  const { onBattleDone } = battles,
    roam = useRoam({ journey, battles }),
    tower = useTower({ journey });

  const world = useWorld({ journey, battles });
  const { openJournal, backToWorld, goBack, spotVisible, spotDone, onSpot, onExitZone, onMove, worldPaused, travel } = world;

  const evolving = useEvolution({ journey });
  const { evoPair, onEvoCommit, onEvoChoice } = evolving;

  const saves = useSaves({ journey });
  const { resetNow, setOptions, exportNow, importNow, begin } = saves;
  const wrap = (children: React.ReactNode) => (
    <div
      data-flow=""
      className={`bs-root ${journal?.options.highContrast ? 'hc' : ''} ${journal?.options.reducedMotion ? 'rm' : ''}`}
      data-testid="beasts-root"
    >
      {children}
      {note && (
        <div className="bs-note-bar" role="alert">
          <span>{note}</span>
          <button type="button" onClick={() => setNote('')} aria-label="Dismiss">
            ✕
          </button>
        </div>
      )}
      {toast && (
        <div className="bs-toast" role="status">
          {toast}
        </div>
      )}
    </div>
  );

  if (screen === 'home')
    return wrap(
      <>
        <Home
          journal={journal}
          unlockAll={unlockAll}
          onContinue={() => {
            if (journal) {
              enterWorld(journal, journal.at.x ? journal.at : undefined);
              announce(journal.zone);
            }
          }}
          onNew={() => (journal ? setConfirmNew(true) : setScreen('new'))}
          onDuel={() => setScreen('duel')}
          onTower={() => setScreen('tower')}
          onRecords={() => {
            recordsBack.current = 'home';
            setScreen('records');
          }}
          onOptions={() => setOpts(true)}
          onExit={onExit}
          onAtlas={() => openJournal('atlas', 'home')}
        />
        {confirmNew && (
          <Ask
            title="Start a new journey?"
            yes="Erase and start"
            no="Keep my journal"
            yesTestId="new-confirm"
            onNo={() => setConfirmNew(false)}
            onYes={() => {
              setConfirmNew(false);
              resetNow();
              setScreen('new');
            }}
          >
            The journal of {journal?.keeper.name} is erased, with every creature in it.
          </Ask>
        )}
        {opts && journal && (
          <OptionsPanel
            options={journal.options}
            onChange={setOptions}
            onClose={() => setOpts(false)}
            onExport={exportNow}
            onImport={importNow}
            onReset={resetNow}
            unlockAll={unlockAll}
          />
        )}
        {opts && !journal && (
          <Modal
            title="Options"
            onClose={() => setOpts(false)}
            actions={
              <Btn v="primary" onClick={() => setOpts(false)}>
                Done
              </Btn>
            }
          >
            <p>Begin a journey to change options; they are kept inside each journal.</p>
          </Modal>
        )}
      </>,
    );
  if (screen === 'new') return wrap(<NewJourney onStart={begin} onBack={() => setScreen('home')} />);
  if (screen === 'duel') return wrap(<Duel journal={journal} onExit={() => setScreen('home')} />);
  if (!journal)
    return wrap(
      <Home
        journal={null}
        unlockAll={unlockAll}
        onContinue={() => undefined}
        onNew={() => setScreen('new')}
        onDuel={() => setScreen('duel')}
        onTower={() => undefined}
        onRecords={() => undefined}
        onOptions={() => undefined}
        onExit={onExit}
        onAtlas={() => undefined}
      />,
    );
  if (screen === 'party')
    return wrap(
      <Party
        journal={journal}
        edit={edit}
        onClose={backToWorld}
        onEvolve={uid => {
          backToWorld();
          setEvo(uid);
          evoDone.current = () => setScreen('party');
        }}
      />,
    );
  if (screen === 'journal')
    return wrap(
      <JournalScreen
        journal={journal}
        tab={journalTab}
        onTravel={journalBack.current === 'world' ? travel : undefined}
        onClose={() => goBack(journalBack.current === 'world' && (journal.records.battles || journal.team.length) ? 'world' : 'home')}
      />,
    );
  if (screen === 'tower')
    return wrap(
      <TowerScreen
        journal={journal}
        done={tower.done}
        onFight={tower.fight}
        onStop={tower.stop}
        onRead={() => tower.setDone(null)}
        onClose={() => {
          tower.setDone(null);
          setScreen('home');
        }}
      />,
    );
  if (screen === 'records') return wrap(<Records journal={journal} onClose={() => goBack(recordsBack.current)} />);
  if (screen === 'credits')
    return wrap(
      <Credits
        onDone={() => {
          setScreen('world');
          say(story.EPILOGUE, () => afterChange(jr.current!, () => enterWorld(jr.current!)));
        }}
      />,
    );
  if (screen === 'battle' && battle)
    return wrap(
      <Battle
        key={battle.seed}
        start={battle.state}
        mood={battle.tower ? 'rift' : (MOOD_OF[battle.zone] ?? 'meadow')}
        options={journal.options}
        title={battle.title}
        seed={battle.seed}
        canBind={!battle.opponent}
        owned={!!journal.owned[activeOf(battle.state, 1).species]}
        onDone={battle.tower ? tower.onFloorDone : onBattleDone}
        portrait={
          battle.opponent &&
          (SPECIES_BY_ID[battle.opponent.portrait] ? creatureUrl(battle.opponent.portrait) : bArt(`npc/${battle.opponent.portrait}.webp`))
        }
      />,
    );
  // on its own: the world is only built once the result has been read
  if (result)
    return wrap(
      <BattleResult
        outcome={result.o}
        title={result.title}
        journal={journal}
        lead={(journal.team.find(c => c.hp > 0) ?? journal.team[0]).species}
        onClose={() => {
          const a = result.after;
          setResult(null);
          a();
        }}
        onRetry={
          result.retry &&
          (() => {
            const again = result.retry!;
            setResult(null);
            again();
          })
        }
      />,
    );
  const z = ZONE_BY_ID[journal.zone],
    goal = goalOf(journal);
  return wrap(
    <main className={`bs-worldscreen ${dlg ? 'talk' : ''} ${menu ? 'held' : ''}`} data-testid="bs-worldscreen">
      <WorldHud journey={journey} journal={journal} world={world} z={z} goal={goal} />
      {area && (
        <World
          journal={journal}
          area={area}
          start={start}
          spotVisible={spotVisible}
          spotDone={spotDone}
          roam={roam}
          onSpot={onSpot}
          onExit={onExitZone}
          onMove={onMove}
          paused={worldPaused}
          goal={goal}
        />
      )}
      {dlg && (
        <Dialogue
          lines={dlg.lines}
          onDone={() => {
            const t = dlg.then;
            setDlg(null);
            t?.();
          }}
        />
      )}
      {evo && evoPair && (
        <EvolutionScene
          from={evoPair.from}
          to={evoPair.to}
          level={evoPair.level}
          nick={evoPair.name}
          rare={evoPair.rare}
          still={journal.options.reducedMotion || systemReducedMotion()}
          onCommit={onEvoCommit}
          onDone={onEvoChoice}
        />
      )}
      {shop && <Shop journal={journal} edit={edit} onClose={() => setShop(false)} />}
      {sanct && <Sanctuary journal={journal} edit={edit} onClose={() => setSanct(false)} />}
      {opts && (
        <OptionsPanel
          options={journal.options}
          onChange={setOptions}
          onClose={() => setOpts(false)}
          onExport={exportNow}
          onImport={importNow}
          onReset={resetNow}
          unlockAll={unlockAll}
        />
      )}
      <WorldPause journey={journey} journal={journal} world={world} />
      {arrive && !chapterCard && (
        <div key={arrive.n} className="bs-arrive" role="status" data-testid="bs-arrive">
          <small>Creatures Lv {ZONE_BY_ID[arrive.zone as keyof typeof ZONE_BY_ID]?.levels.join('–')}</small>
          <b>{ZONE_BY_ID[arrive.zone as keyof typeof ZONE_BY_ID]?.name}</b>
        </div>
      )}
      {chapterCard && (
        <div className="bs-chapter" role="status" data-testid="bs-chapter">
          <small>Chapter {chapterCard}</small>
          <h2>{story_chapter(chapterCard)}</h2>
        </div>
      )}
    </main>,
  );
}
