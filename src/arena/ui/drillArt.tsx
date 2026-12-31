/** What a drill asks for, drawn on a tactics board: the pitch, you (cyan), the others (pink), the core (gold) and the path to take. */
import type { ReactNode } from 'react';
import { moveIcon } from './kit';

const you = (x: number, y: number) => <circle className="you" cx={x} cy={y} r="5" />,
  foe = (x: number, y: number) => <circle className="foe" cx={x} cy={y} r="5" />,
  core = (x: number, y: number) => <circle className="core" cx={x} cy={y} r="3.6" />;
const ring = (x: number, y: number, r = 9) => <circle className="ring" cx={x} cy={y} r={r} />,
  path = (d: string, c = '') => <path className={`go ${c}`} d={d} markerEnd="url(#am-tip)" />;
const BOARD: Record<string, ReactNode> = {
  move_aim: (
    <>
      {path('M26 58 L52 24 L82 58 L112 24 L138 52')}
      {ring(52, 24, 7)}
      {ring(82, 58, 7)}
      {ring(112, 24, 7)}
      {ring(140, 54, 7)}
      {you(26, 58)}
    </>
  ),
  strikes: (
    <>
      {path('M52 42 L126 28')}
      {ring(104, 32, 11)}
      {you(40, 45)}
      {core(52, 42)}
    </>
  ),
  banks: (
    <>
      {path('M48 54 L98 8 L150 40')}
      {you(38, 60)}
      {core(48, 54)}
      {foe(138, 42)}
    </>
  ),
  pass_receive: (
    <>
      {path('M50 56 L102 26')}
      {path('M112 24 L128 58', 'thin')}
      {you(40, 60)}
      {core(50, 56)}
      <circle className="you" cx="110" cy="22" r="5" />
      {ring(130, 62, 7)}
    </>
  ),
  over_top: (
    <>
      {path('M46 50 C 66 4, 98 4, 122 46')}
      {you(34, 52)}
      {core(46, 50)}
      {foe(84, 50)}
      {ring(126, 52, 7)}
    </>
  ),
  boost_intercept: (
    <>
      {path('M140 22 L18 44', 'am-bad')}
      {path('M62 68 L74 38')}
      {core(140, 22)}
      {you(60, 71)}
      {ring(76, 34, 8)}
    </>
  ),
  skill_moves: (
    <>
      {path('M40 58 L84 10 L128 44')}
      {ring(84, 11, 8)}
      {you(30, 64)}
      {core(40, 58)}
    </>
  ),
  perfect_block: (
    <>
      {path('M118 34 L46 40', 'am-bad')}
      {path('M46 48 L118 44')}
      {ring(34, 44, 11)}
      {you(34, 44)}
      {core(46, 44)}
      {foe(128, 38)}
    </>
  ),
  saves: (
    <>
      {path('M116 14 L20 36', 'am-bad')}
      {path('M130 42 L22 42', 'am-bad')}
      {path('M112 70 L20 48', 'am-bad')}
      {core(132, 42)}
      {you(24, 42)}
    </>
  ),
  abilities_forms: (
    <>
      {ring(80, 42, 12)}
      {ring(80, 42, 21)}
      {ring(80, 42, 30)}
      {you(80, 42)}
      {core(42, 30)}
      {core(118, 30)}
      {core(58, 66)}
      {core(104, 66)}
    </>
  ),
  scrimmage: (
    <>
      {path('M62 50 L112 30 L148 40')}
      {you(48, 54)}
      {core(60, 50)}
      {foe(116, 50)}
    </>
  ),
  free: (
    <>
      {path('M44 56 C 70 8, 100 74, 128 30')}
      {you(38, 60)}
      {core(130, 28)}
    </>
  ),
};
/** a lesson about one move shows that move's emblem on the board */
const EMBLEM: Record<string, string> = { supersonic: 'sonic', chain: 'full' };
export const Board = ({ id, art }: { id: string; art?: boolean }) => (
  <svg className="am-board" viewBox="0 0 160 84" aria-hidden="true">
    <defs>
      <marker id="am-tip" viewBox="0 0 8 8" refX="6" refY="4" markerWidth="4.500" markerHeight="4.500" orient="auto">
        <path d="M0 0 L8 4 L0 8 Z" />
      </marker>
    </defs>
    <g className="lines">
      <rect x="8" y="5" width="144" height="74" rx="10" />
      <path d="M80 5 V79" />
      <circle cx="80" cy="42" r="14" />
      <path d="M8 30 H3 V54 H8 M152 30 H157 V54 H152" />
    </g>
    {art ? <image className="emblem" href={moveIcon(EMBLEM[id] ?? id)} x="47" y="9" width="66" height="66" /> : (BOARD[id] ?? BOARD.free)}
  </svg>
);
