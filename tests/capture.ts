/** Draws what each room looks like from its middle, for the reflections. Runs in the local site only: see README. */
import { Color, CubeCamera, FloatType, type Group, type Scene, type WebGLRenderer, WebGLCubeRenderTarget } from 'three';
import { EVEN } from '../src/world/light';
import { type RoomId, museumAt } from '../src/world/place';
import { middle } from '../src/world/room';

interface Stage { gl: WebGLRenderer; scene: Scene; groups: Record<RoomId, Group> }
export async function capture(id: RoomId, n = 256): Promise<string> {
  const { gl, scene, groups } = (window as unknown as { __stage: Stage }).__stage;
  const target = new WebGLCubeRenderTarget(n, { type: FloatType }), eye = new CubeCamera(0.1, 60, target), was = Object.values(groups).map((g) => [g, g.visible] as const);
  was.forEach(([g]) => { g.visible = g === groups[id]; });
  eye.position.copy(middle(id)); if (id === 'museum') eye.position.z += museumAt(false);
  eye.update(gl, scene); was.forEach(([g, v]) => { g.visible = v; });
  const c = document.createElement('canvas'); c.width = n * 6; c.height = n;
  const x = c.getContext('2d')!, k = new Color();
  for (let f = 0; f < 6; f++) {
    const a = new Float32Array(n * n * 4), p = x.createImageData(n, n);
    await gl.readRenderTargetPixelsAsync(target, 0, 0, n, n, a, f);
    for (let i = 0; i < n * n; i++) { k.setRGB(a[i * 4]! / EVEN, a[i * 4 + 1]! / EVEN, a[i * 4 + 2]! / EVEN).convertLinearToSRGB(); p.data.set([k.r * 255, k.g * 255, k.b * 255, 255], i * 4); }
    x.putImageData(p, f * n, 0);
  }
  target.dispose();
  return c.toDataURL('image/png');
}
