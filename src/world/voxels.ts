import { BoxGeometry, BufferAttribute, BufferGeometry, Color } from 'three';

export interface Block { at: [number, number, number]; size?: [number, number, number]; color: string }

/** Many boxes become one mesh with its own colours, so a whole tree costs one draw call. */
export function build(blocks: Block[]): BufferGeometry {
  const pos: number[] = [], nor: number[] = [], col: number[] = [], idx: number[] = [];
  const c = new Color();
  for (const { at, size = [1, 1, 1], color } of blocks) {
    const box = new BoxGeometry(...size);
    const base = pos.length / 3;
    const p = box.attributes.position!, n = box.attributes.normal!;
    c.set(color);
    for (let i = 0; i < p.count; i++) {
      pos.push(p.getX(i) + at[0], p.getY(i) + at[1], p.getZ(i) + at[2]);
      nor.push(n.getX(i), n.getY(i), n.getZ(i));
      col.push(c.r, c.g, c.b);
    }
    for (const i of box.index!.array) idx.push(i + base);
    box.dispose();
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3));
  g.setAttribute('color', new BufferAttribute(new Float32Array(col), 3));
  g.setIndex(idx);
  return g;
}

/** The same "random" numbers every time, so the world does not change between visits. */
export function random(seed: number): () => number {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const pick = <T,>(r: () => number, list: readonly T[]) => list[Math.floor(r() * list.length)]!;

export const HEART = { alia: ['#ff8a96', '#ff7285', '#f4607c'], zangar: ['#3fd0c9', '#22b9b8', '#149fa8'] } as const;

/** One heart, two halves. */
export function heart(): BufferGeometry {
  const r = random(7), s = 0.25, R = 11;
  const inside = (i: number, j: number, k: number) => {
    const x = (i + 0.5) / 7.6, y = (j + 0.5) / 7.6 + 0.12, z = (k + 0.5) / 5.2;
    const a = x * x + 1.0 * z * z + y * y - 1;
    return a * a * a - x * x * y * y * y - 0.1 * z * z * y * y * y < 0;
  };
  const blocks: Block[] = [];
  for (let i = -R; i < R; i++) for (let j = -R; j < R; j++) for (let k = -R; k < R; k++) {
    if (!inside(i, j, k)) continue;
    const buried = inside(i + 1, j, k) && inside(i - 1, j, k) && inside(i, j + 1, k)
      && inside(i, j - 1, k) && inside(i, j, k + 1) && inside(i, j, k - 1);
    if (buried) continue;
    blocks.push({ at: [(i + 0.5) * s, (j + 0.5) * s, (k + 0.5) * s], size: [s, s, s], color: pick(r, i < 0 ? HEART.alia : HEART.zangar) });
  }
  return build(blocks);
}

export function island(): BufferGeometry {
  const r = random(21), blocks: Block[] = [], R = 9;
  const grass = ['#6fae5a', '#64a453', '#7ab862', '#5b9a50'], soil = ['#7a5236', '#6d4930', '#855b3d'], rock = ['#5a5570', '#4e4a64', '#676281'];
  for (let x = -R; x <= R; x++) for (let z = -R; z <= R; z++) {
    const d = Math.hypot(x, z) + r() * 0.9;
    if (d > R) continue;
    const depth = Math.max(1, Math.round((1 - (d / R) ** 1.6) * 6 + r() * 1.6));
    const path = Math.abs(x) <= 1 && z > -3 && z < 8;
    blocks.push({ at: [x, -0.5, z], color: path ? pick(r, ['#d9c3a0', '#cdb591', '#e2cfae']) : pick(r, grass) });
    for (let y = 1; y <= depth; y++) {
      const edge = Math.hypot(x, z) > 2 || y === depth;
      if (edge) blocks.push({ at: [x, -0.5 - y, z], color: pick(r, y < 3 ? soil : rock) });
    }
    if (!path && d > 3 && r() < 0.16) {
      blocks.push({ at: [x + r() * 0.5 - 0.25, 0.14, z + r() * 0.5 - 0.25], size: [0.07, 0.28, 0.07], color: '#4c8a46' });
      blocks.push({ at: [blocks.at(-1)!.at[0], 0.34, blocks.at(-1)!.at[2]], size: [0.2, 0.16, 0.2], color: pick(r, ['#ffd166', '#ff8fa3', '#fff1e6', '#9bdcf0']) });
    }
  }
  return build(blocks);
}

export function tree(seed: number): BufferGeometry {
  const r = random(seed), blocks: Block[] = [], h = 5 + Math.floor(r() * 3), s = 0.5;
  for (let y = 0; y < h; y++) blocks.push({ at: [0, (y + 0.5) * s, 0], size: [s, s, s], color: pick(r, ['#6b4532', '#5e3c2b']) });
  const R = 3.3;
  for (let x = -4; x <= 4; x++) for (let y = -2; y <= 3; y++) for (let z = -4; z <= 4; z++) {
    const d = Math.hypot(x, y * 1.35, z) + r() * 0.9;
    if (d > R || (d < R - 1.7 && y < 2)) continue;
    blocks.push({ at: [x * s, (h + y) * s, z * s], size: [s, s, s], color: pick(r, ['#ffc2d1', '#ffb3c6', '#ff9fb8', '#ffd6e0']) });
  }
  return build(blocks);
}

export function lantern(): { post: BufferGeometry; light: BufferGeometry } {
  return {
    post: build([
      { at: [0, 0.7, 0], size: [0.14, 1.4, 0.14], color: '#4b3a4f' },
      { at: [0, 1.42, 0], size: [0.4, 0.08, 0.4], color: '#3c2e41' },
      { at: [0, 1.86, 0], size: [0.46, 0.1, 0.46], color: '#3c2e41' },
    ]),
    light: build([{ at: [0, 1.64, 0], size: [0.3, 0.36, 0.3], color: '#ffd68a' }]),
  };
}
