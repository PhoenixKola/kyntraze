/** Choose one to three heroes and read every form before a practice battle. Formation follows each hero's role. Forms are all open here (practice sandbox); the planned progression unlock is stated next to each. */
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { ASSET_BASE } from '../../app/assetBase';
import { ABILITIES, ENCOUNTERS, ENEMIES, HEROES, HERO_IDS } from '../content';
import { normalizeParty } from '../core/actors';
import { CONTRACT_BY_ID, DIFFICULTY } from '../content/contracts';
import { blankProfile, hasUltimate, levelOf, milestoneFor, requirementText, unlockedForms, type Profile } from '../progression/profile';
import { portraitUrl } from '../presentation/views';
import { Face, Ground, Page, Painting } from './Kit';
import { art } from './format';
import { usePad } from './usePad';

const BLANK = blankProfile();
const ico = (n: string) => `${ASSET_BASE}ui/icons/${n}.png`;
const ROW = ['Front', 'Middle', 'Back'];
/** With a `profile` this is a contract: levels, wounds and awakened forms are the hero's own. Without one it is the practice sandbox. */
export function PartySelect({
  encounter,
  initial,
  profile,
  notice,
  joined = HERO_IDS,
  required,
  title,
  onBack,
  onBegin,
}: {
  encounter: string;
  initial: string[];
  profile?: Profile;
  notice?: string /** the heroes who can be picked */;
  joined?: string[] /** a hero this fight cannot start without */;
  required?: string;
  /** the campaign's own name for the fight */ title?: string;
  onBack: () => void;
  onBegin: (party: string[]) => void;
}) {
  const enc = ENCOUNTERS[encounter],
    contract = profile ? CONTRACT_BY_ID[encounter] : null;
  const start = () => {
    const list = initial.filter(h => joined.includes(h));
    if (required && !list.includes(required)) list.splice(2, 1, required);
    if (!list.length) list.push(joined[0]);
    return normalizeParty(list);
  };
  const [picks, setPicks] = useState<string[]>(start),
    [focus, setFocus] = useState(() => joined.indexOf(start()[0])),
    [formView, setFormView] = useState(0),
    [note, setNote] = useState('');
  const hero = HEROES[joined[focus] ?? joined[0]],
    form = hero.forms[Math.min(formView, hero.forms.length - 1)],
    order = picks.length ? normalizeParty(picks) : [];
  const toggle = (id: string) =>
    setPicks(p => {
      if (id === required && p.includes(id)) {
        setNote(`This fight needs ${HEROES[id].name}.`);
        return p;
      }
      if (p.includes(id)) {
        setNote('');
        return p.filter(x => x !== id);
      }
      if (p.length >= 3) {
        setNote('Three heroes at most: remove one first.');
        return p;
      }
      setNote('');
      return [...p, id];
    });
  const allDown = !!profile && picks.length > 0 && picks.every(h => profile.heroes[h].ko);
  const down =
    profile && !allDown
      ? normalizeParty(picks)
          .filter(h => profile.heroes[h].ko)
          .map(h => HEROES[h].name)
      : [];
  const downNote = down.length
    ? `${down.join(' and ')} ${down.length > 1 ? 'are' : 'is'} down and will start the fight fallen: rest at a rest point first.`
    : '';
  const begin = () => {
    if (!picks.length) {
      setNote('Pick at least one hero.');
      return;
    }
    if (allDown) {
      setNote('Everyone picked is down: rest at camp first.');
      return;
    }
    onBegin(normalizeParty(picks));
  };
  const open = profile ? unlockedForms(profile, hero.id) : null,
    locked = !!open && !open.includes(form.id);
  const look = (i: number) => {
    setFocus(i);
    setFormView(0);
  };
  const press = (k: string) => {
    const key = k.toLowerCase();
    if (key === 'escape') onBack();
    else if (key === 'arrowleft' || key === 'a') look((focus + joined.length - 1) % joined.length);
    else if (key === 'arrowright' || key === 'd') look((focus + 1) % joined.length);
    else if (key === 'arrowup' || key === 'w') setFormView(v => (v + hero.forms.length - 1) % hero.forms.length);
    else if (key === 'arrowdown' || key === 's') setFormView(v => (v + 1) % hero.forms.length);
    else if (key === ' ') toggle(hero.id);
    else if (key === 'enter') begin();
    else return false;
    return true;
  };
  const handler = useRef(press);
  handler.current = press;
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (handler.current(e.key)) e.preventDefault();
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, []);
  usePad(k => {
    handler.current(k);
  }, 'Enter');
  const size = enc.sizes[Math.max(0, order.length - 1)];
  const kinds = form.abilities
      .map(id => ABILITIES[id])
      .filter(a => a.kind === 'attack' || a.kind === 'technique' || a.kind === 'signature'),
    say = note || downNote || notice;
  return (
    <Page
      testId="tx-partyselect"
      title={title ?? enc.name}
      sub={
        contract && profile
          ? `Recommended level ${contract.level}, ${DIFFICULTY[profile.difficulty].name.toLowerCase()} difficulty${required ? `. ${HEROES[required].name} must take part` : ''}`
          : 'Training: level 1, every form open, no rewards'
      }
      onBack={onBack}
      backTestId="tx-party-back"
      scene={art(`${enc.arena}_bg.webp`)}
      className="tm-line"
      attrs={{ 'data-pad-self': '' }}
      right={
        <ul className="against" aria-label="Against you">
          {[...new Set(size.enemies)].map(id => (
            <li key={id} title={ENEMIES[id].name}>
              <Face foe={ENEMIES[id].art} />
              <span>
                <b>{ENEMIES[id].name}</b>
                <small>
                  {ENEMIES[id].weak.length ? `Weak to ${ENEMIES[id].weak.join(', ')}` : 'No weakness'}
                  {size.enemies.filter(x => x === id).length > 1 ? `, ${size.enemies.filter(x => x === id).length} of them` : ''}
                </small>
              </span>
            </li>
          ))}
        </ul>
      }
      foot={
        <>
          <p className="keys">
            <kbd>←→</kbd> hero <kbd>↑↓</kbd> form <kbd>Space</kbd> add or remove
          </p>
          <div className="rows">
            {ROW.map((r, i) => (
              <span key={r} className={order[i] ? 'on' : ''}>
                {order[i] ? <img src={portraitUrl(order[i], 0)} alt="" /> : <i aria-hidden="true" />}
                <b>{order[i] ? HEROES[order[i]].name : 'Open'}</b>
                <small>{r}</small>
              </span>
            ))}
          </div>
          {say && (
            <em role="alert" data-testid="tx-party-note">
              {say}
            </em>
          )}
          <button type="button" className="kz-b primary" onClick={begin} disabled={!picks.length || allDown} data-testid="tx-begin">
            Begin the battle
          </button>
        </>
      }
    >
      <section className={`line n${joined.length}`} aria-label="Heroes">
        {joined.map((id, i) => {
          const slot = order.indexOf(id),
            s = profile?.heroes[id],
            hp = s ? (s.ko ? 0 : Math.max(0.01, s.hp)) : 1;
          return (
            <button
              key={id}
              type="button"
              aria-pressed={slot >= 0}
              className={`tx-hero ${id} ${focus === i ? 'on' : ''} ${slot >= 0 ? 'picked' : ''} ${s?.ko ? 'ko' : ''}`}
              style={{ '--i': i } as CSSProperties}
              onClick={() => {
                look(i);
                toggle(id);
              }}
              onMouseEnter={() => {
                if (focus !== i) look(i);
              }}
              data-testid={`tx-hero-${id}`}
            >
              <Painting hero={id} form={focus === i ? form.id : 0} />
              <span className="tag">
                {slot >= 0 ? (
                  <>
                    <i aria-hidden="true">✓</i>
                    {ROW[slot]}
                    {id === required ? ', needed' : ''}
                  </>
                ) : (
                  'Add'
                )}
              </span>
              <span className="who">
                <b>{HEROES[id].name}</b>
                <small>
                  {profile ? `Level ${levelOf(profile, id)}${hasUltimate(profile, id) ? ', Ultimate' : ''}` : HEROES[id].role.split(':')[0]}
                </small>
                {s && (
                  <>
                    <i className="hp" style={{ '--p': hp } as CSSProperties} />
                    <small className="hpn">{s.ko ? 'DOWN' : `${Math.max(1, Math.round(hp * 100))}% health`}</small>
                  </>
                )}
              </span>
            </button>
          );
        })}
      </section>
      <section className={`form ${hero.id}`} aria-label={`${hero.name}'s forms`} data-testid="tx-forms">
        <div className="tabs" role="tablist" aria-label="Forms">
          {hero.forms.map((f, i) => (
            <button
              key={f.id}
              type="button"
              role="tab"
              aria-selected={form.id === f.id}
              className={`${form.id === f.id ? 'on' : ''} ${open && !open.includes(f.id) ? 'locked' : ''}`}
              onClick={() => setFormView(i)}
              data-testid={`tx-formtab-${i}`}
            >
              <img src={portraitUrl(hero.id, i)} alt="" draggable={false} />
              <span>{f.id ? f.name : 'Base'}</span>
            </button>
          ))}
        </div>
        <div className="tale" key={`${hero.id}-${form.id}`}>
          <h2>{form.id ? form.name : hero.name}</h2>
          <p className="edge">{form.edge}</p>
          <p className="limit">{form.limit}</p>
          {form.id > 0 && (
            <dl aria-label="Form numbers">
              {(
                [
                  ['Damage', `×${form.dmg.toFixed(2)}`],
                  ['Speed', `×${form.spd.toFixed(2)}`],
                  ['Needs', `${form.entry} Drive`],
                  ['Drains', `${form.drain} a turn`],
                  ['Lasts', `${form.maxActs} turns`],
                ] as const
              ).map(([k, v]) => (
                <div key={k}>
                  <dt>{k}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
            </dl>
          )}
          <ul>
            {kinds.map(a => (
              <li key={a.id} className={a.kind}>
                <img src={ico(a.icon)} alt="" draggable={false} />
                <div>
                  <b>{a.name}</b>
                  <em>
                    {a.kind === 'signature' ? 'Signature' : a.kind === 'attack' ? 'Attack' : 'Technique'}
                    {a.cost > 0 && ` · ${a.cost} Energy`}
                  </em>
                  <small>{a.text}</small>
                </div>
              </li>
            ))}
          </ul>
        </div>
        <Ground field={enc.field} long />
        <p className={`unlock ${locked ? 'locked' : ''}`} data-testid="tx-unlock">
          {!form.id ? (
            'Always available. Transform during the battle once Drive is high enough.'
          ) : !profile ? (
            `Open here. In the story: ${requirementText(milestoneFor(hero.id, form.id)!, BLANK)}`
          ) : locked ? (
            <>
              <b>Not awakened.</b> {requirementText(milestoneFor(hero.id, form.id)!, profile)}
            </>
          ) : (
            'Awakened. Transform during the battle once Drive is high enough.'
          )}
        </p>
      </section>
    </Page>
  );
}
