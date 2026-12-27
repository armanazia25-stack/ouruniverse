import { useLoader, useThree } from '@react-three/fiber';
import { useMemo } from 'react';
import { Color, DoubleSide, type Material, type Mesh, MeshBasicMaterial, MeshStandardMaterial, ShaderChunk, type Texture, Vector2, Vector3, type WebGLProgramParametersWithUniforms } from 'three';
import { baked, EVEN, PictureLoader, reflection, tile } from './light';
import { useModel } from './models';
import { ROOMS, type RoomId, small } from './place';
import { lit } from './sun';

type Look = { color: string; rough?: number; metal?: number; map?: 'oak' | 'marble'; relief?: 'oak_n' | 'plaster_n' | 'cloth_n'; bump?: number; shine?: number };
export type Looks = Record<string, Look>;

const GOLD: Look = { color: '#b09a62', rough: 0.32, metal: 1, shine: 1.9 };
const BOOKS: Looks = { b1: { color: '#7c2a30' }, b2: { color: '#2c465e' }, b3: { color: '#cbb995' }, b4: { color: '#3c5743' }, b5: { color: '#a8692f' } };

/** What every surface is made of, room by room. */
const LOOKS: Record<RoomId, Looks> = {
  home: {
    ...BOOKS, floor: { color: '#ffffff', rough: 0.34, map: 'oak', relief: 'oak_n', bump: 0.4, shine: 0.8 }, oakdark: { color: '#9c7a62', rough: 0.42, map: 'oak', relief: 'oak_n', bump: 0.4 },
    ceiling: { color: '#f4f1ec', rough: 0.95 }, wall: { color: '#e9dcc8', rough: 0.92, relief: 'plaster_n', bump: 0.3 }, trim: { color: '#f3f0ea', rough: 0.55 }, mould: { color: '#efe4d3', rough: 0.6 }, brass: GOLD, frame: { color: '#17181a', rough: 0.4 },
    iron: { color: '#1d1e20', rough: 0.38, metal: 0.7 }, rug: { color: '#c3ab98', rough: 1, relief: 'cloth_n', bump: 1.1 }, linen: { color: '#efe6d8', rough: 1, relief: 'cloth_n', bump: 0.8 }, marble: { color: '#efebe5', rough: 0.2, map: 'marble' }, soot: { color: '#1b1816', rough: 0.95 }, brick: { color: '#6b4a3c', rough: 0.95 }, paper: { color: '#efe6d3', rough: 0.95 }, rugline: { color: '#8a6660', rough: 1 },
  },
  hall: {
    floor: { color: '#e9e6e3', rough: 0.05, metal: 0.22, map: 'marble', shine: 1.7 }, ceiling: { color: '#d3d1cf', rough: 0.95 }, wall: { color: '#867d76', rough: 0.62 }, mould: { color: '#80776f', rough: 0.5 }, trim: { color: '#f4f2ef', rough: 0.2, shine: 0.9 },
    brass: GOLD, steel: { color: '#a3977c', rough: 0.3, metal: 1, shine: 1.2 }, art: { color: '#2b272a', rough: 0.62, shine: 0.3 }, artframe: { color: '#141213', rough: 0.35 }, black: { color: '#0d0d0e', rough: 0.25 },
  },
  lift: { floor: { color: '#ffffff', rough: 0.08, map: 'marble' }, ceiling: { color: '#e4e0da', rough: 0.9 }, wood: { color: '#8d6448', rough: 0.3, map: 'oak' }, steel: { color: '#b08f5a', rough: 0.26, metal: 1, shine: 1.2 }, mirror: { color: '#c9c7c2', rough: 0.03, metal: 1, shine: 1 }, black: { color: '#0d0d0e', rough: 0.2 } },
  museum: {
    floor: { color: '#e9dccb', rough: 0.3, map: 'oak', relief: 'oak_n', bump: 0.3, shine: 0.8 }, ceiling: { color: '#f3f2ef', rough: 0.95 }, wall: { color: '#f4f2ee', rough: 0.94, relief: 'plaster_n', bump: 0.16 }, trim: { color: '#f1efeb', rough: 0.5 },
    steel: { color: '#a3977c', rough: 0.3, metal: 1, shine: 1.2 }, black: { color: '#131314', rough: 0.4 }, linen: { color: '#8d8579', rough: 1, relief: 'cloth_n', bump: 0.9 }, oakdark: { color: '#8a6a52', rough: 0.4, map: 'oak' },
  },
  cabinet: {
    ...BOOKS, floor: { color: '#b79a84', rough: 0.3, map: 'oak', relief: 'oak_n', bump: 0.35, shine: 0.9 }, ceiling: { color: '#dcd9d5', rough: 0.95 }, wall: { color: '#4d5a61', rough: 0.7 }, mould: { color: '#49565d', rough: 0.55 }, trim: { color: '#efece7', rough: 0.3 }, brass: GOLD,
    black: { color: '#111213', rough: 0.22 }, oakdark: { color: '#94705a', rough: 0.36, map: 'oak', relief: 'oak_n', bump: 0.3 }, rug: { color: '#9a8f8b', rough: 1, relief: 'cloth_n', bump: 1 }, leather: { color: '#3d2c25', rough: 0.45 }, cone: { color: '#2a2a2d', rough: 0.6 }, iron: { color: '#1b1b1d', rough: 0.4 }, paper: { color: '#efece4', rough: 0.9 }, screen: { color: '#050506', rough: 0.15 }, screen2: { color: '#050506', rough: 0.15 },
  },
  dream: {
    floor: { color: '#8f7668', rough: 0.26, map: 'oak', relief: 'oak_n', bump: 0.3, shine: 1.1 }, ceiling: { color: '#232c4a', rough: 0.95 }, wall: { color: '#333d5c', rough: 0.7 }, mould: { color: '#303a58', rough: 0.6 }, trim: { color: '#f0eee9', rough: 0.5 },
    brass: GOLD, linen: { color: '#cfc4b2', rough: 1, relief: 'cloth_n', bump: 0.9 }, paper: { color: '#f4ecdb', rough: 0.9 }, leather: { color: '#8d2c3f', rough: 0.5 }, oakdark: { color: '#94705a', rough: 0.36, map: 'oak', relief: 'oak_n', bump: 0.3 },
    rug: { color: '#b3a6ad', rough: 1, relief: 'cloth_n', bump: 1 }, iron: { color: '#1d1e20', rough: 0.6 }, black: { color: '#15161c', rough: 0.4 },
  },
  cinema: {
    carpet: { color: '#77191f', rough: 1, relief: 'cloth_n', bump: 1.3 }, ceiling: { color: '#343a36', rough: 0.95 }, wall: { color: '#717f77', rough: 0.85, relief: 'cloth_n', bump: 0.35 }, seam: { color: '#262725', rough: 0.9 }, drape: { color: '#232326', rough: 1 },
    black: { color: '#1a1a1b', rough: 0.4 }, stage: { color: '#3b3b3d', rough: 0.5 }, trim: { color: '#f0eee9', rough: 0.4 }, step: { color: '#ffd9a0', rough: 0.6 }, floor: { color: '#77191f', rough: 1 },
  },
};
/** Lamps and lit glass, brighter than white so that they sparkle in the floor. */
const LAMPS: Record<string, [string, number]> = { glow: ['#fff1dc', 3.2], lamp: ['#ffca82', 2.6], glass: ['#efd9b4', 0.8], screen: ['#f4f2ea', 1.5], star: ['#e8ecff', 1.6], moon: ['#ffe9c4', 0.9] };

const GAIN: Record<RoomId, number> = { home: 0.85, hall: 0.8, lift: 0.75, museum: 0.95, cabinet: 1.4, dream: 1.3, cinema: 2.1 };

export interface Room { id: RoomId; scene: ReturnType<typeof useModel>['scene']; dim: { value: number }; shift: Vector3; env: Texture }

export function useRoom(id: RoomId): Room {
  const { scene } = useModel(`home/${id}`);
  const { gl } = useThree();
  const [light, around, oak, marble, oakN, plasterN, clothN] = useLoader(PictureLoader, [`/world/home/${id}_light.webp`, `/world/home/${id}_env.webp`, ...['oak', 'marble', 'oak_n', 'plaster_n', 'cloth_n'].map((n) => `/world/home/${n}.webp`)]) as [ImageBitmap, ImageBitmap, ImageBitmap, ImageBitmap, ImageBitmap, ImageBitmap, ImageBitmap];
  return useMemo(() => {
    const glow = baked(light), env = reflection(gl, around);
    const maps = { oak: tile('oak', oak, 0.5, 0.5, true), marble: tile('marble', marble, 0.4, 0.2, true) }, reliefs = { oak_n: tile('oak_n', oakN, 0.5, 0.5, false), plaster_n: tile('plaster_n', plasterN, 0.7, 0.7, false), cloth_n: tile('cloth_n', clothN, 4, 4, false) };
    maps.marble.offset.set(0.5, 0);
    const dim = { value: 1 }, shift = new Vector3(), made: Record<string, Material> = {};
    const [x0, x1, z0, z1] = ROOMS[id].box, low = new Vector3(x0, ROOMS[id].low ?? 0, z0), high = new Vector3(x1, ROOMS[id].high, z1), eye = middle(id);

    /** Weave, grain and plaster also darken and lighten the surface itself, so they are seen in soft light and on phones too. */
    const grain = (s: WebGLProgramParametersWithUniforms, l: Look) => {
      if (!l.relief || (small && l.relief === 'plaster_n')) return;
      const t = reliefs[l.relief]; s.uniforms.uGrain = { value: t };
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vGrain;').replace('#include <begin_vertex>', `#include <begin_vertex>\nvGrain = uv * vec2(${t.repeat.x.toFixed(2)}, ${t.repeat.y.toFixed(2)});`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vGrain; uniform sampler2D uGrain;')
        .replace('#include <map_fragment>', `#include <map_fragment>\n{ vec2 g = texture2D(uGrain, vGrain).xy * 2. - 1.; diffuseColor.rgb *= clamp(1. + (g.x * .7 + g.y) * ${{ cloth_n: 0.75, oak_n: 0.3, plaster_n: 0.07 }[l.relief].toFixed(2)}, .55, 1.4); }`);
    };
    const make = (name: string): Material => {
      const lamp = LOOKS[id][name] ? undefined : LAMPS[name];
      if (lamp) return new MeshBasicMaterial({ color: new Color(lamp[0]).multiplyScalar(lamp[1]), side: DoubleSide });
      const l = LOOKS[id][name] ?? { color: '#888888' };
      // Walls, ceilings and cloth hardly shine: their light is all in the baked picture, and drawing them costs almost nothing
      if (!l.metal && (l.rough ?? 0.8) >= (small ? 0.5 : 0.6) && (small || !l.relief || l.rough! > 0.9)) {
        const m = new MeshBasicMaterial({ color: l.color, lightMap: glow, lightMapIntensity: Math.PI * 4 * GAIN[id], side: DoubleSide, ...(l.map && { map: maps[l.map] }) });
        m.onBeforeCompile = (s) => { grain(s, l); s.uniforms.uDim = dim; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uDim;').replace('#include <opaque_fragment>', 'outgoingLight *= uDim;\n#include <opaque_fragment>'); };
        m.customProgramCacheKey = () => `wall${l.relief ?? ''}`; m.name = name;
        return id === 'home' ? lit(m, 'flat', name === 'linen' ? 0.4 : 0) : m;
      }
      const m = new MeshStandardMaterial({
        color: l.color, roughness: l.rough ?? 0.8, metalness: l.metal ?? 0, lightMap: glow, lightMapIntensity: Math.PI * 4 * GAIN[id], side: DoubleSide, envMap: env, envMapIntensity: (l.shine ?? 0.6) * EVEN,
        ...(l.map && { map: maps[l.map] }), ...(l.relief && (!small || l.relief === 'oak_n') && { normalMap: reliefs[l.relief], normalScale: new Vector2(l.bump ?? 0.5, l.bump ?? 0.5) }),
      });
      m.onBeforeCompile = (s) => {
        grain(s, l); Object.assign(s.uniforms, { uDim: dim, uLow: { value: low }, uHigh: { value: high }, uEye: { value: eye }, uShift: { value: shift } });
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRoom; uniform vec3 uShift;').replace('#include <project_vertex>', '#include <project_vertex>\nvRoom = (modelMatrix * vec4(transformed, 1.)).xyz - uShift;');
        s.fragmentShader = s.fragmentShader
          .replace('#include <common>', '#include <common>\nvarying vec3 vRoom; uniform float uDim; uniform vec3 uLow, uHigh, uEye;')
          // Reflections come from this very room, bent to its walls, so lamps and doors stand in the marble where they should
          .replace('#include <envmap_physical_pars_fragment>', ShaderChunk.envmap_physical_pars_fragment.replace('vec4 envMapColor = textureLod( envMap, envMapRotation * reflectVec,',
            `vec3 wallAt = max((uHigh - vRoom) / reflectVec, (uLow - vRoom) / reflectVec);
             reflectVec = normalize(vRoom + reflectVec * max(0., min(min(wallAt.x, wallAt.y), wallAt.z)) - uEye);
             vec4 envMapColor = textureLod( envMap, envMapRotation * reflectVec,`))
          // The baked light already holds every lamp, so lamps of the scene are left out here
          .replace('#include <lights_fragment_begin>', `${ShaderChunk.lights_fragment_begin}\nreflectedLight.directDiffuse = vec3(0.); reflectedLight.directSpecular = vec3(0.);`)
          .replace('#include <lights_fragment_maps>', ShaderChunk.lights_fragment_maps.replace('irradiance += getIBLIrradiance( geometryNormal );', ''))
          .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.indirectDiffuse *= uDim; reflectedLight.indirectSpecular *= uDim;');
      };
      m.customProgramCacheKey = () => `room${l.relief ?? ''}`; m.name = name;
      return id === 'home' ? lit(m) : m;
    };
    scene.traverse((o) => {
      const m = o as Mesh; if (!m.isMesh) return;
      const name = (m.material as { name: string }).name; if (!name) return;
      if (name === 'seat') {
        const seat = new MeshBasicMaterial({ color: '#d3141c', vertexColors: true });
        seat.onBeforeCompile = (s) => { s.uniforms.uDim = dim; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uDim;').replace('#include <color_fragment>', `diffuseColor.rgb *= vColor.rgb * vColor.rgb * ${(2 * GAIN[id]).toFixed(2)} * uDim;`); };
        m.material = seat; return;
      }
      m.material = made[name] ??= make(name);
    });
    return { id, scene, dim, shift, env };
  }, [gl, scene, light, around, oak, marble, oakN, plasterN, clothN, id]);
}

export function middle(id: RoomId): Vector3 {
  const [x0, x1, z0, z1] = ROOMS[id].box;
  return id === 'cinema' ? new Vector3(6, 0.9, 7.5) : id === 'museum' ? new Vector3(0, 1.6, 4.6) : new Vector3((x0 + x1) / 2, 1.5, (z0 + z1) / 2);
}
