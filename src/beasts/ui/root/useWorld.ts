import { type Screen, story_secret } from './shared';
import { useCallback, useEffect } from 'react';
import { QUESTS } from '../../content/quests';
import { OPPONENT_BY_ID } from '../../content/opponents';
import { QUEST_RULES, progressKey, questProgress } from '../../content/questRules';
import * as story from '../../content/story';
import { SPECIES_BY_ID } from '../../content/species';
import { ITEM } from '../../content/items';
import { addItem, type Journal } from '../../core/progress';
import { availableOpponent, denCreatures, hasFlag, setFlag, zoneOpen } from '../../core/session';
import { denReady, enterDen } from '../../core/hunt';
import { Rng, hash32 } from '../../core/rng';
import { areaOf } from '../../world/areaData';
import type { Exit, Spot } from '../../world/areas';
import type { Pt } from '../../world/walk';
import { sfx } from '../../presentation/audio';
import type { Line } from '../Misc';
import { mentorOfTrial } from '../mentor';
import type { Journey } from './useJourney';
import type { Battles } from './useBattles';
/** What happens when you walk up to something. */
export function useWorld({ journey, battles }: { journey: Journey; battles: Battles }) {
  const {
    jr,
    edit,
    say,
    setShop,
    setSanct,
    flash,
    setStart,
    posRef,
    announce,
    setScreen,
    journalBack,
    setJournalTab,
    dlg,
    battle,
    result,
    evo,
    shop,
    sanct,
    opts,
    menu,
    chapterCard,
    screen,
    setMenu,
    enterWorld,
  } = journey;
  const { startOpponent, startWild } = battles;
  // ---------- world interactions
  const spotVisible = useCallback(
    (s: Spot) => {
      const j = jr.current;
      if (!j) return false;
      if (s.showWhen && !hasFlag(j, s.showWhen)) return false;
      if (s.hideWhen && hasFlag(j, s.hideWhen)) return false;
      if (s.opponent) {
        const o = OPPONENT_BY_ID[s.opponent];
        if (o?.requires && !hasFlag(j, o.requires) && s.kind !== 'academy') return false;
      }
      if (s.kind === 'quest' && s.quest) {
        const q = QUESTS.find(x => x.id === s.quest);
        if (q?.needs && !hasFlag(j, q.needs)) return false;
        if (s.text && j.quests[s.quest] !== 'open') return false;
        if (s.text && hasFlag(j, `got_${s.id}`)) return false;
        if (!s.text && j.quests[s.quest] === 'done') return false;
      }
      return true;
    },
    [jr],
  );
  const spotDone = useCallback(
    (s: Spot) => {
      const j = jr.current!;
      if (s.opponent && s.kind !== 'rematch') return j.beaten.includes(s.opponent) && s.kind !== 'academy';
      if (s.kind === 'secret') return j.secrets.includes(s.secret!) && !(story_secret(s.secret!).needs && denReady(j, s.secret!));
      return false;
    },
    [jr],
  );
  const hasTalent = (j: Journal, t: string) =>
    t === 'lens' ? (j.items.lens ?? 0) > 0 : j.team.some(c => SPECIES_BY_ID[c.species].talent === t) || (j.items.charm ?? 0) > 0;
  const completeQuest = useCallback(
    (qid: string, giver: string) => {
      const q = QUESTS.find(x => x.id === qid)!;
      edit(j => {
        j.coins += q.reward.coins;
        if (q.reward.item) addItem(j, q.reward.item[0], q.reward.item[1]);
        j.quests[qid] = 'done';
        setFlag(j, q.sets);
      });
      sfx('level');
      say([
        { who: giver, text: `That is exactly what I hoped for. Thank you, ${jr.current!.keeper.name}.` },
        {
          text: `Quest complete: ${q.name}. +${q.reward.coins} coins${q.reward.item ? `, ${q.reward.item[1]} × ${ITEM[q.reward.item[0]].name}` : ''}.`,
        },
      ]);
    },
    [edit, say, jr],
  );
  // biome-ignore lint/correctness/useExhaustiveDependencies: reads the journal through a ref
  const onSpot = useCallback(
    (s: Spot) => {
      const j = jr.current!;
      const name = s.label.split(':')[0];
      if (s.kind === 'sign') {
        say((s.text ?? []).map(t => ({ text: t })));
        return;
      }
      if (s.kind === 'shop') {
        say([{ who: 'Brindle', portrait: 'shopkeeper', text: 'Welcome in! Everything a Keeper needs, priced fairly.' }], () =>
          setShop(true),
        );
        return;
      }
      if (s.kind === 'sanctuary') {
        setSanct(true);
        return;
      }
      if (s.kind === 'academy') {
        const o = OPPONENT_BY_ID.academy_moss;
        if (!j.beaten.includes(o.id))
          say([...story.ACADEMY_PRE, { who: 'Moss Golem', portrait: 'academy_master', text: o.intro }], () => startOpponent(o));
        else
          say([
            {
              who: 'Professor Alder',
              portrait: 'academy_master',
              text: story.LESSONS[(j.flags.lessons ?? 0) % story.LESSONS.length],
            },
          ]);
        if (j.beaten.includes(o.id))
          edit(x => {
            x.flags.lessons = ((x.flags.lessons ?? 0) + 1) % story.LESSONS.length;
          });
        return;
      }
      if (s.kind === 'secret') {
        const sec = s.secret!;
        const data = story_secret(sec);
        if (j.secrets.includes(sec)) {
          if (!data.needs || !denReady(j, sec)) return;
          const foes = denCreatures(j, data.zone, new Rng(hash32(j.seed, sec, j.records.battles)));
          say([{ text: 'Something has made its bed here. It is a long way from its own realm.' }], () => {
            edit(x => enterDen(x, sec));
            void startWild(foes);
          });
          return;
        }
        if (data.needs && !hasTalent(j, data.needs)) {
          say([
            {
              text: `You sense something here. ${data.needs === 'lens' ? 'A Field Lens might reveal what.' : `A creature with the ${data.needs} talent could help.`}`,
            },
          ]);
          return;
        }
        edit(x => {
          x.secrets.push(sec);
          if (data.reward.coins) x.coins += data.reward.coins;
          if (data.reward.item) addItem(x, data.reward.item[0], data.reward.item[1]);
        });
        sfx('level');
        say(
          [
            { text: data.reward.text },
            {
              text: [
                data.reward.coins ? `+${data.reward.coins} coins` : '',
                data.reward.item ? `${data.reward.item[1]} × ${ITEM[data.reward.item[0]].name}` : '',
              ]
                .filter(Boolean)
                .join(' · '),
            },
          ].filter(l => l.text),
        );
        return;
      }
      if (s.kind === 'quest' && s.quest) {
        const qid = s.quest,
          q = QUESTS.find(x => x.id === qid)!,
          rule = QUEST_RULES[qid],
          st = j.quests[qid];
        if (s.text) {
          // a field object
          if (st !== 'open') return;
          const need = rule.kind === 'collect' ? rule.target : 1;
          const have = (j.flags[progressKey(qid)] ?? 0) + 1;
          edit(x => {
            setFlag(x, `got_${s.id}`);
            x.flags[progressKey(qid)] = have;
          });
          sfx('ui');
          say([
            ...s.text.map(t => ({ text: t })),
            {
              text:
                have >= need
                  ? `That is all of the ${rule.kind === 'collect' ? rule.noun : ''}. Return to ${q.giver}.`
                  : `${have} of ${need}.`,
            },
          ]);
          return;
        }
        if (st === 'done') {
          say([{ who: q.giver, portrait: s.portrait, text: 'Thank you again, Keeper.' }]);
          return;
        }
        if (st !== 'open') {
          edit(x => {
            x.quests[qid] = 'open';
          });
          say([{ who: q.giver, portrait: s.portrait, text: q.blurb }, { text: `New quest: ${q.name}. ${q.goal}` }]);
          return;
        }
        const pr = questProgress(j, qid);
        if (pr.ready) completeQuest(qid, q.giver);
        else
          say([
            { who: q.giver, portrait: s.portrait, text: `Still working on it? ${q.goal}` },
            {
              text:
                rule.kind === 'collect'
                  ? `${pr.have} of ${pr.need} so far.`
                  : `You still need ${rule.kind === 'owns' ? rule.noun : rule.noun}.`,
            },
          ]);
        return;
      }
      if (s.opponent) {
        const o = OPPONENT_BY_ID[s.opponent];
        const av = availableOpponent(j, o);
        if (!av.ok) {
          say([
            {
              who: o.name,
              portrait: o.portrait,
              text:
                av.why === 'Already beaten.'
                  ? 'Good battle earlier. Come back after the story, I may have more to show you.'
                  : 'Not yet. Finish what is ahead of you first.',
            },
          ]);
          return;
        }
        const lines: Line[] = o.id === 'rival_1' ? story.RIVAL_INTRO : [];
        const mentor = o.kind === 'trial' ? (mentorOfTrial(o.id) ?? undefined) : undefined;
        say([...lines, { who: name, portrait: o.portrait, text: o.intro, ...(mentor ? { mentor } : {}) }], () => startOpponent(o));
        return;
      }
      say([{ who: name, portrait: s.portrait, text: 'Good to see you.' }]);
    },
    [edit, say, startOpponent, completeQuest],
  );
  const onExitZone = useCallback(
    (ex: Exit) => {
      const j = jr.current!;
      const o = zoneOpen(j, ex.to);
      if (!o.open) {
        flash(o.why ?? 'The way is closed.');
        const a = areaOf(j.zone);
        const back = { x: ex.at.x + (a.spawn.x - ex.at.x) * 0.2, y: ex.at.y + (a.spawn.y - ex.at.y) * 0.2 };
        setStart({ ...back });
        return;
      }
      edit(x => {
        x.zone = ex.to;
        x.at = ex.arrive;
      });
      sfx('switch');
      posRef.current = { ...ex.arrive };
      setStart({ ...ex.arrive });
      announce(ex.to);
    },
    [edit, flash, announce, posRef, setStart, jr],
  );
  /** straight to an open realm from the map, arriving where its road begins */
  const travel = useCallback(
    (zone: Journal['zone']) => {
      const j = jr.current!;
      if (!zoneOpen(j, zone).open || zone === j.zone) return;
      const { spawn } = areaOf(zone);
      edit(x => {
        x.zone = zone;
        x.at = { ...spawn };
      });
      sfx('switch');
      enterWorld(jr.current!);
      announce(zone);
    },
    [edit, enterWorld, announce, jr],
  );
  const onMove = useCallback(
    (p: Pt) => {
      posRef.current = p;
    },
    [posRef],
  );
  const backToWorld = useCallback(() => {
    if (posRef.current) setStart({ ...posRef.current });
    setScreen('world');
  }, [setStart, setScreen, posRef]);
  const goBack = useCallback(
    (s: Screen) => {
      if (s === 'world') backToWorld();
      else setScreen(s);
    },
    [backToWorld, setScreen],
  );
  const openJournal = useCallback(
    (tab: 'species' | 'quests' | 'atlas' | 'milestones', from: Screen) => {
      journalBack.current = from;
      setJournalTab(tab);
      setScreen('journal');
    },
    [setScreen, setJournalTab, journalBack],
  );
  const worldPaused = !!(dlg || battle || result || evo || shop || sanct || opts || menu || chapterCard);

  // ---------- keyboard shortcuts in the world
  useEffect(() => {
    if (screen !== 'world' || worldPaused) return;
    const k = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLElement && /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
      const c = e.key.toLowerCase();
      if (c === 'p') setScreen('party');
      else if (c === 'j') openJournal('species', 'world');
      else if (c === 'm') openJournal('atlas', 'world');
      else if (c === 'q') openJournal('quests', 'world');
      else if (c === 'escape') setMenu(true);
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [screen, worldPaused, openJournal, setScreen, setMenu]);
  return { travel, openJournal, backToWorld, goBack, spotVisible, spotDone, onSpot, onExitZone, onMove, worldPaused };
}
export type WorldActions = ReturnType<typeof useWorld>;
