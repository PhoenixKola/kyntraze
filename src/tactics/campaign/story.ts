/** The campaign's written story: "The Far Side", an aftermath of Fracture Chronicles. Canon it builds on and never undoes: the four keepers knotted the Unbroken Line, the Sovereign's cutting ended, and the seam itself stayed open with something on the far side noticing. That something ("the Answer") has no shape of its own, so it wears what the hollow offices left behind. */
export type Speaker =
  'NARRATOR' | 'KAI' | 'REN' | 'SORA' | 'VEX' | 'ASTRA' | 'MIRA' | 'OREN' | 'ILO' | 'SEF' | 'BRAM' | 'HESTA' | 'THE ANSWER';
export interface Line {
  who: Speaker;
  text: string;
}
export interface SceneDef {
  id: string;
  chapter: number;
  title: string;
  place: string /** art key under art/tactics/story, or an area map for field talk */;
  art: string;
  lines: Line[];
}

const S = (id: string, chapter: number, title: string, place: string, art: string, lines: [Speaker, string][]): SceneDef => ({
  id,
  chapter,
  title,
  place,
  art,
  lines: lines.map(([who, text]) => ({ who, text })),
});
const N: Speaker = 'NARRATOR',
  K: Speaker = 'KAI',
  R: Speaker = 'REN',
  O: Speaker = 'SORA',
  V: Speaker = 'VEX',
  AS: Speaker = 'ASTRA';

const LIST: SceneDef[] = [
  /* ------------------------------------------------------------- chapter 1 */
  S('prologue', 1, 'After the Knot', 'The world, some weeks later', 'key_title', [
    [N, 'Four keepers knotted the Unbroken Line, and the cutting stopped.'],
    [N, 'The seam the Line crosses was never closed. Something on the far side felt the promise hold again.'],
    [N, 'It has no shape of its own. It has begun to try on the ones that were left behind.'],
  ]),
  S('ch1_open', 1, 'The Light Left On', 'The Gloam Circuit, the relay gate', 'key_ch1', [
    ['MIRA', 'Kai. The relay tower lit itself an hour ago. I did not touch it. Nobody did.'],
    [K, 'This is the tower I ran past.'],
    ['MIRA', 'There are shapes walking the circuit. They look like Hollow, but they all take the same step at the same time.'],
    [K, 'Then I walk in. Stand first, strike second. I learned that one the slow way.'],
  ]),
  S('ren_join', 1, 'Two at the Gate', 'The Gloam Circuit, after the patrol', 'map_gloam', [
    [R, 'You were going to take the whole circuit alone?'],
    [K, 'Part of it. Then I was going to send for you.'],
    [R, 'I saw the tower from the Reliquary wall. Whatever lit it wanted to be seen.'],
    [K, 'Shields ahead. They hold like the Order held.'],
    [R, 'They hold like someone copying the Order. Watch their feet. Then watch me.'],
  ]),
  S('sora_join', 1, 'One Set of Footsteps', 'The Gloam Circuit, the broken relay', 'map_gloam', [
    [O, 'Every echo down here walks with the same weight on the same heel. Someone learned one keeper and made forty.'],
    [R, 'Sora. You could have said hello first.'],
    [O, 'Hello. There is a choir further in. I would rather not meet it with only two of you.'],
    [K, 'Three, then. Can your phoenix see the tower from here?'],
    [O, 'It will not look at it. That is why I came.'],
  ]),
  S('warden_pre', 1, 'The Keeper’s Coat', 'The Gloam Circuit, the guardian ring', 'key_ch1', [
    [N, 'The Fracture Warden stands where it fell in the old stories, whole again.'],
    [K, 'We took its thread. It should not be able to stand.'],
    [R, 'Then do not fight the one you remember. Fight the one in front of you.'],
  ]),
  S('ch1_end', 1, 'No Thread', 'The Gloam Circuit, after', 'map_gloam', [
    [O, 'No thread inside. No beast. It was a shape pulled over nothing, like a coat on a chair.'],
    [K, 'The office is empty. Something is wearing it.'],
    ['MIRA', 'The signal did not stop here. It jumped to the Ashen Expanse. The old outer gate is opening.'],
    [R, 'From which side?'],
    ['MIRA', 'That is the part I do not like.'],
  ]),
  /* ------------------------------------------------------------- chapter 2 */
  S('ch2_open', 2, 'The Gate Held Open', 'The Ashen Expanse, the outer gate', 'key_ch2', [
    ['OREN', 'I kept this gate under three commanders. I have never seen it pushed from the outside of the world.'],
    [R, 'I was told to abandon it once. I am not asking anyone’s permission this time.'],
    [V, 'It will come through here because it remembers this gate being left open.'],
    [K, 'Vex. How long have you been standing there?'],
    [V, 'Since before you smelled the smoke. I was early once before, and they called me the cause. I would rather be early again.'],
    [R, 'Then be early beside us.'],
  ]),
  S('ashen_mid', 2, 'What It Learns', 'The Ashen Expanse, the training court', 'map_ashen', [
    ['OREN', 'Those raiders fought like green recruits yesterday. Today they cover each other.'],
    [O, 'It is not getting stronger. It is getting taught. By us.'],
    [R, 'Then we show it nothing we are not willing to face twice.'],
  ]),
  S('vex_oath', 2, 'The Exile’s Word', 'The Ashen Expanse, the burned causeway', 'map_ashen', [
    [V, 'The Order made me swear to watch the seam. Then it voted to cut the Line, and I said no.'],
    [K, 'And they threw you out for keeping the oath.'],
    [V, 'An oath does not need the people who first heard it. Stand with me. I want it witnessed.'],
  ]),
  S('seraph_pre', 2, 'The Empty Wing', 'The Ashen Expanse, the scorched ring', 'key_ch2', [
    [N, 'The Null Seraph drops out of a sky with no wind in it.'],
    [O, 'It hides before it dives, exactly as it used to. Whatever wears it has only memory to work from.'],
    [R, 'Memory is enough to kill us. Do not swing at empty air.'],
  ]),
  S('ch2_end', 2, 'Held', 'The Ashen Expanse, after', 'map_ashen', [
    ['OREN', 'The gate is shut. First time I have shut it with everyone still behind it.'],
    [V, 'It did not try to break the gate. It watched how you held it.'],
    [O, 'The next voice is above the clouds. The Citadel choir is singing again.'],
  ]),
  /* ------------------------------------------------------------- chapter 3 */
  S('ch3_open', 3, 'Names Without Singers', 'Aetherfall Citadel, the arrival terrace', 'key_ch3', [
    ['ILO', 'The choir sang the keepers’ names for years. I knew every one. Today it is singing them wrong.'],
    [O, 'Wrong how?'],
    ['ILO', 'Perfectly. No breath between them. No one who loved a name sings it like that.'],
    [O, 'Then it copied the song and missed the reason for it.'],
  ]),
  S('aether_mid', 3, 'The Clean Cut', 'Aetherfall Citadel, the garden court', 'map_aetherfall', [
    [O, 'When I first stood here I admired how straight the cuts were.'],
    [K, 'And now?'],
    [O, 'Now I think precision with nothing behind it is the thing we are fighting.'],
    [R, 'Good. Miss one on purpose. It will not know what to do.'],
  ]),
  S('astra_join', 3, 'The Weight of Stars', 'Aetherfall Citadel, the observatory bridge', 'map_aetherfall', [
    [AS, 'You are walking where the bridge has already fallen once. Step on the lit stones only.'],
    [O, 'Astra. The keeper of the Observatory. I thought the Aetherfall took you with it.'],
    [AS, 'It took the floor. I stayed with the sky. Something below is pulling the cuts straight, and I know that weight.'],
    [K, 'Then you know where it is anchored.'],
    [AS, 'Everything has a weight. Take me with you, and I will show you what this one is made of.'],
    [N, 'Orvath uncoils from the dark of the observatory dome, and the bridge holds.'],
  ]),
  S('castellan_pre', 3, 'The Gate Without a Crown', 'Aetherfall Citadel, the grand gate', 'map_aetherfall', [
    [K, 'The Castellan. I fought it standing still.'],
    [V, 'It will remember that you did.'],
    [K, 'It will remember how. It cannot remember why. Stillfire is the why.'],
  ]),
  S('choir_pre', 3, 'The Roll', 'Aetherfall Citadel, the choir loft', 'key_ch3', [
    ['ILO', 'If you silence it, the names go quiet too.'],
    [O, 'They will not. I will carry them out myself. All of them, with the pauses.'],
    [N, 'The Hollow Choir opens three mouths around one silent core.'],
  ]),
  S('ch3_end', 3, 'With the Pauses', 'Aetherfall Citadel, after', 'map_aetherfall', [
    ['ILO', 'You said the last name slowly.'],
    [O, 'It was someone’s.'],
    [V, 'The song pointed down before it ended. Into the folds. The Accord’s old rooms.'],
    [R, 'Your old rooms.'],
    [V, 'Yes.'],
  ]),
  /* ------------------------------------------------------------- chapter 4 */
  S('ch4_open', 4, 'What the Oath Is For', 'The Paradox Dimension, the entry glass', 'key_ch4', [
    ['SEF', 'I file what the folds repeat. They used to repeat the night of the cut. Now they repeat you.'],
    [K, 'Us?'],
    ['SEF', 'Your guard. Your strikes. The way you wait for each other. It practises them in the mirrors.'],
    [V, 'Then it has reached the one thing it cannot rehearse, and it knows.'],
  ]),
  S('paradox_mid', 4, 'Seven Chairs', 'The Paradox Dimension, the mirrored hall', 'key_ch4', [
    [V, 'Seven chairs. I stood in front of them and said the Line was not theirs to spend.'],
    [O, 'Did any of them hesitate?'],
    [V, 'One. Not long enough. I have spent years being angry that it was not longer.'],
    [R, 'And now?'],
    [V, 'Now I have people who would not have needed the pause.'],
  ]),
  S('regent_pre', 4, 'The Borrowed Hand', 'The Paradox Dimension, the throne platform', 'map_paradox', [
    [N, 'The Paradox Regent raises its hand, and its echoes raise theirs a moment late.'],
    [O, 'The late one is the copy. Strike the one that moves first.'],
  ]),
  S('ch4_end', 4, 'It Asks', 'The Paradox Dimension, after', 'map_paradox', [
    ['THE ANSWER', 'You wait for each other. I have done it exactly. Nothing holds.'],
    [K, 'It talked.'],
    [V, 'It cannot copy a promise. So it is coming to take one.'],
    ['SEF', 'The seam is open all the way. You could walk to it from here, if you were foolish.'],
    [R, 'Foolish together, then.'],
  ]),
  /* ------------------------------------------------------------- chapter 5 */
  S('ch5_open', 5, 'The Far Side', 'The seam, the stitched road', 'key_ch5', [
    [N, 'The road is made of the Line itself: stone after stone, held by thread.'],
    [O, 'Every stitch is a bond somebody kept. We are walking on them.'],
    [K, 'Then step gently. And keep moving.'],
  ]),
  S('final_pre', 5, 'The Empty Seat', 'The seam, the broken dais', 'key_ch5', [
    [N, 'The Sovereign is gone. What stands up on the dais is the seat it left, with anchors for roots and limbs for arms.'],
    ['THE ANSWER', 'You held. I want to know how. Give it to me and I will hold too.'],
    [R, 'It is not a thing you hand over.'],
    ['THE ANSWER', 'Then I will open you and look.'],
    [V, 'We did not come to close the seam. We came to keep it.'],
    [K, 'Together. On my mark.'],
  ]),
  S('ending', 5, 'The Watch', 'The seam, after', 'key_end1', [
    [N, 'The empty seat comes apart. Underneath there is no face, only something very large and very new to being refused.'],
    ['THE ANSWER', 'It does not come loose.'],
    [O, 'No. You make your own. Slowly. With someone.'],
    ['THE ANSWER', 'How long?'],
    [R, 'As long as it takes. We will be here.'],
    [N, 'It draws back past the seam. It leaves the door open, and for the first time it does not reach through.'],
  ]),
  S('epilogue', 5, 'The Fire Kept', 'The sanctuary, morning', 'key_end2', [
    [K, 'So we are the Order now.'],
    [V, 'No. The Order had chairs.'],
    [O, 'A watch, then. Four people and a fire.'],
    [R, 'And whoever else keeps their word.'],
    [N, 'Beyond the sky the thin line of the seam stays lit. Someone is learning how to wait.'],
  ]),
  /* ------------------------------------------------------------- optional trials */
  S('trial_mirror_pre', 3, 'The Price, Again', 'The Ashen Expanse, the records vault', 'map_ashen', [
    ['OREN', 'There is a mirror in the vault that was not there yesterday. It is wearing your face, Ren.'],
    [R, 'Good. I owe that one a second answer.'],
  ]),
  S('trial_mirror_end', 3, 'What You Spend', 'The Ashen Expanse, the records vault', 'map_ashen', [
    [R, 'It could copy how hard I hit. It never once spent anything.'],
    [R, 'I know what the eclipse costs now. I will pay it for the right door.'],
  ]),
  S('trial_oath_pre', 4, 'Judgment Asked', 'The Gloam Circuit, the old tribunal ring', 'map_gloam', [
    ['MIRA', 'Something is standing in the old tribunal ring. It asked for the exile by name.'],
    [V, 'The Oathkeeper. What wears it kept the vows too faithfully to lie. I will hear it.'],
  ]),
  S('trial_oath_end', 4, 'Judged for the Oath', 'The Gloam Circuit, the old tribunal ring', 'map_gloam', [
    [N, 'The Oathkeeper lowers its blade and speaks in a borrowed, careful voice: “Kept.”'],
    [V, 'Then the exile is over, and the watch is mine.'],
  ]),
];
export const SCENES: Record<string, SceneDef> = Object.fromEntries(LIST.map(s => [s.id, s]));

export const CHAPTERS: { n: number; name: string; area: string; hero: string; art: string; blurb: string }[] = [
  { n: 1, name: 'The Light Left On', area: 'gloam', hero: 'kai', art: 'key_ch1', blurb: 'A relay Kai once ran past lights itself.' },
  {
    n: 2,
    name: 'The Gate Held Open',
    area: 'ashen',
    hero: 'ren',
    art: 'key_ch2',
    blurb: 'The outer gate is being pushed from outside the world.',
  },
  {
    n: 3,
    name: 'Names Without Singers',
    area: 'aetherfall',
    hero: 'sora',
    art: 'key_ch3',
    blurb: 'The Citadel choir sings the keepers’ names without breathing.',
  },
  {
    n: 4,
    name: 'What the Oath Is For',
    area: 'paradox',
    hero: 'vex',
    art: 'key_ch4',
    blurb: 'The folds have stopped replaying the past. They rehearse you.',
  },
  { n: 5, name: 'The Far Side', area: 'seam', hero: 'kai', art: 'key_ch5', blurb: 'Walk the stitched road and keep the seam.' },
];

export const CREDITS: [string, string[]][] = [
  ['KYNTRAZE', ['Fracture Tactics', 'The Far Side']],
  [
    'The keepers',
    [
      'Kai, bonded to the dragon',
      'Ren, bonded to the fox',
      'Sora, bonded to the phoenix',
      'Vex, bonded to the guardian',
      'Astra, bonded to the leviathan',
    ],
  ],
  [
    'Those who stayed',
    ['Mira, relay technician', 'Oren, gatewarden', 'Ilo, who listens', 'Sef, archivist', 'Bram, merchant', 'Hesta, lorekeeper'],
  ],
  [
    'Made with',
    [
      'Phaser, React and TypeScript',
      'Hero rigs built in Blender',
      'Illustration generated with ImageGen and finished by script',
      'Music and sound from Fracture Rush',
    ],
  ],
  ['', ['Thank you for keeping the watch.']],
];
