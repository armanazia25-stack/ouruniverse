import { useFrame } from '@react-three/fiber';
import { useMemo } from 'react';
import { AdditiveBlending, BufferAttribute, BufferGeometry, DoubleSide, ShaderMaterial } from 'three';
import { calm } from './beat';
import { small, strain } from './place';
import { WAY } from './sun';

/** Windows in the room's own metres: from, to along z; low, high. */
const WINDOWS = [[-3.1, -1.1], [1.1, 3.1]] as const, LOW = 0.35, HIGH = 2.65, X = -5.5, LONG = 6.2, SHEETS = small ? 3 : 8, DUST = small ? 50 : 130;

/** The sun in the air: thin sheets of light from each window, and dust that drifts through them. */
export function Beams() {
  const { sheets, dust, look, specks } = useMemo(() => {
    const at: number[] = [], where: number[] = [], index: number[] = [], specksAt: number[] = [], seed: number[] = [];
    for (const [a, b] of WINDOWS) {
      for (let i = 0; i < SHEETS; i++) {
        const z = a + 0.08 + ((i + 0.5) / SHEETS) * (b - a - 0.16), n = at.length / 3;
        for (const [y, far] of [[LOW, 0], [HIGH, 0], [HIGH, 1], [LOW, 1]] as const) { at.push(X + WAY.x * LONG * far, y + WAY.y * LONG * far, z + WAY.z * LONG * far); where.push(far, y === LOW ? 0 : 1); }
        index.push(n, n + 1, n + 2, n, n + 2, n + 3);
      }
      for (let i = 0; i < DUST; i++) {
        const far = Math.random() * LONG * 0.8, y = LOW + Math.random() * (HIGH - LOW) + WAY.y * far; if (y < 0.05) continue;
        specksAt.push(X + WAY.x * far, y, a + Math.random() * (b - a) + WAY.z * far); seed.push(Math.random());
      }
    }
    const sheets = new BufferGeometry(); sheets.setAttribute('position', new BufferAttribute(new Float32Array(at), 3)); sheets.setAttribute('uv', new BufferAttribute(new Float32Array(where), 2)); sheets.setIndex(index);
    const dust = new BufferGeometry(); dust.setAttribute('position', new BufferAttribute(new Float32Array(specksAt), 3)); dust.setAttribute('seed', new BufferAttribute(new Float32Array(seed), 1));
    const look = new ShaderMaterial({
      transparent: true, depthWrite: false, side: DoubleSide, blending: AdditiveBlending, toneMapped: false,
      vertexShader: 'varying vec2 vUv; varying vec3 vAt; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position, 1.); vAt = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `varying vec2 vUv; varying vec3 vAt;
        void main(){
          vec3 n = normalize(cross(dFdx(vAt), dFdy(vAt))), v = cameraPosition - vAt; float d = length(v);
          float a = smoothstep(0., .05, vUv.y) * smoothstep(1., .95, vUv.y) * smoothstep(.03, .3, vUv.x) * (1. - smoothstep(.45, 1., vUv.x)) * smoothstep(0., .5, abs(dot(n, v / d))) * smoothstep(.3, 1.4, d);
          a *= 1. - .55 * smoothstep(.02, 0., abs(vUv.y - .70)); // the bar across the window
          gl_FragColor = vec4(vec3(1., .82, .58) * a * ${(0.2 / SHEETS).toFixed(4)}, 1.);
        }`,
    });
    const specks = new ShaderMaterial({
      transparent: true, depthWrite: false, blending: AdditiveBlending, toneMapped: false, uniforms: { t: { value: 0 } },
      vertexShader: `attribute float seed; uniform float t; varying float vA;
        void main(){ vec3 p = position + vec3(sin(t * .13 + seed * 40.), sin(t * .09 + seed * 71.), cos(t * .11 + seed * 23.)) * .22; vec4 q = modelViewMatrix * vec4(p, 1.);
          vA = (.35 + .65 * abs(sin(t * .5 + seed * 90.))) * smoothstep(.2, .8, -q.z); gl_PointSize = clamp(${small ? '5.' : '7.'} / max(.4, -q.z) * (.6 + seed), 1., 7.); gl_Position = projectionMatrix * q; }`,
      fragmentShader: 'varying float vA; void main(){ float d = length(gl_PointCoord - .5); gl_FragColor = vec4(vec3(1., .86, .64) * vA * .5 * smoothstep(.5, .1, d), 1.); }',
    });
    return { sheets, dust, look, specks };
  }, []);
  useFrame(({ clock }) => { if (strain.tired) { look.visible = specks.visible = false; return; } if (!calm) specks.uniforms.t!.value = clock.elapsedTime; });
  return <><mesh geometry={sheets} material={look} renderOrder={3} /><points geometry={dust} material={specks} renderOrder={3} /></>;
}
