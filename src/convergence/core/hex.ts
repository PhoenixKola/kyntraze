/** The 7x8 board: odd rows sit half a cell to the right. Rows 0-3 are the far half, rows 4-7 the near half. The only mirror is a 180 degree turn, which is an exact isometry of this layout. */
export const COLS = 7,
  ROWS = 8,
  CELLS = COLS * ROWS,
  NEAR_FROM = 4;
export const cellId = (c: number, r: number) => r * COLS + c;
export const colOf = (id: number) => id % COLS;
export const rowOf = (id: number) => Math.floor(id / COLS);
const inBoard = (c: number, r: number) => c >= 0 && c < COLS && r >= 0 && r < ROWS;
/** neighbour offsets in a fixed order: E, W, NE, NW, SE, SW */
const EVEN: readonly (readonly [number, number])[] = [
  [1, 0],
  [-1, 0],
  [0, -1],
  [-1, -1],
  [0, 1],
  [-1, 1],
];
const ODD: readonly (readonly [number, number])[] = [
  [1, 0],
  [-1, 0],
  [1, -1],
  [0, -1],
  [1, 1],
  [0, 1],
];
const NB: number[][] = Array.from({ length: CELLS }, (_, id) => {
  const c = colOf(id),
    r = rowOf(id),
    out: number[] = [];
  for (const [dc, dr] of r & 1 ? ODD : EVEN) if (inBoard(c + dc, r + dr)) out.push(cellId(c + dc, r + dr));
  return out;
});
export const neighbors = (id: number): readonly number[] => NB[id];
const cube = (id: number) => {
  const c = colOf(id),
    r = rowOf(id),
    x = c - (r - (r & 1)) / 2,
    z = r;
  return [x, -x - z, z] as const;
};
export const distance = (a: number, b: number): number => {
  const p = cube(a),
    q = cube(b);
  return Math.max(Math.abs(p[0] - q[0]), Math.abs(p[1] - q[1]), Math.abs(p[2] - q[2]));
};
export const mirror = (id: number): number => cellId(COLS - 1 - colOf(id), ROWS - 1 - rowOf(id));
export const isNear = (id: number) => rowOf(id) >= NEAR_FROM;
/** logical centre in cell units (x grows right, y grows down, rows are 0.866 apart) */
export const centre = (id: number): { x: number; y: number } => ({ x: colOf(id) + (rowOf(id) & 1 ? 0.5 : 0), y: rowOf(id) * 0.8660254 });
export const NEAR_CELLS: readonly number[] = Array.from({ length: CELLS }, (_, i) => i).filter(isNear);
