import { useLoader } from '@react-three/fiber';
import { DoubleSide, MeshPhysicalMaterial, MeshStandardMaterial, RepeatWrapping, type Texture, TextureLoader, Vector3 } from 'three';
import { small } from './place';

interface Options {
  /** Size of the surface pattern, how deep it is, and how much it changes the colour */
  scale: number; depth: number; mottle?: number;
  rough: number; wet?: number;
  /** Light that passes through thin tissue, strongest at the edges */
  glow?: number;
  /** Stretches the object's own coordinates to metres (packed models are stored in small units) */
  unit?: Vector3;
  color?: string; vertexColors?: boolean;
  /** Cuts the round doorway out of the front wall */
  door?: { y: number; r: number };
}

/** Living surfaces without UV maps: the pattern is laid on from three sides and lit as real relief. */
export function tissue(map: Texture, o: Options) {
  map.wrapS = map.wrapT = RepeatWrapping; map.anisotropy = 4;
  const m = o.wet && !small
    ? new MeshPhysicalMaterial({ roughness: o.rough, clearcoat: o.wet, clearcoatRoughness: 0.22 })
    : new MeshStandardMaterial({ roughness: o.wet ? o.rough * 0.75 : o.rough });
  m.vertexColors = o.vertexColors ?? true; m.side = DoubleSide;
  if (o.color) m.color.set(o.color);
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { tMap: { value: map }, uUnit: { value: (o.unit ?? new Vector3(1, 1, 1)).clone().multiplyScalar(o.scale) } });
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vAt; varying vec3 vUp0; varying vec3 vHere; uniform vec3 uUnit;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = position * uUnit; vUp0 = normal; vHere = (modelMatrix * vec4(position, 1.)).xyz;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vAt; varying vec3 vUp0; varying vec3 vHere; uniform sampler2D tMap; vec3 relief;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        ${o.door ? `vec2 dd = vHere.xy - vec2(0., ${o.door.y.toFixed(3)}); if (vHere.z > 0. && dot(dd, dd) < ${(o.door.r ** 2).toFixed(3)}) discard;` : ''}
        vec3 nn = normalize(vUp0), ww = pow(abs(nn), vec3(4.)); ww /= ww.x + ww.y + ww.z;
        vec3 ax = texture2D(tMap, vAt.zy).xyz, ay = texture2D(tMap, vAt.xz).xyz, az = texture2D(tMap, vAt.xy).xyz;
        float hh = ax.z * ww.x + ay.z * ww.y + az.z * ww.z;
        relief = vec3(0., ax.y - .5, ax.x - .5) * ww.x + vec3(ay.x - .5, 0., ay.y - .5) * ww.y + vec3(az.x - .5, az.y - .5, 0.) * ww.z;
        diffuseColor.rgb *= mix(1., .55 + hh * .9, ${(o.mottle ?? 0.6).toFixed(2)});`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        normal = normalize(normal - mat3(viewMatrix) * relief * ${(o.depth * 2).toFixed(3)});`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor * (1.25 - hh * .5), .05, 1.);')
      .replace('#include <emissivemap_fragment>', o.glow
        ? `#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * ${o.glow.toFixed(3)} * (.3 + 1.4 * pow(1. - abs(dot(normal, normalize(vViewPosition))), 2.2));` : '#include <emissivemap_fragment>');
  };
  m.customProgramCacheKey = () => JSON.stringify([o.depth, o.mottle, o.glow, o.door, o.scale]);
  return m;
}

export const useTissue = () => {
  const [fibre, flesh, bone] = useLoader(TextureLoader, ['/world/fibre.webp', '/world/tissue.webp', '/world/bone.webp']) as [Texture, Texture, Texture];
  return { fibre, flesh, bone };
};
