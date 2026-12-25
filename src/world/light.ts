import { CubeTexture, Loader, PMREMGenerator, RepeatWrapping, SRGBColorSpace, Texture, type WebGLRenderer } from 'three';

/** Pictures are unpacked away from the main thread, so a new room never stops the walk. */
class PictureLoader extends Loader<ImageBitmap> {
  override load(url: string, done: (b: ImageBitmap) => void, _: unknown, fail: (e: unknown) => void): void {
    const flip = !/_(light|env)\./.test(url);
    fetch(url).then((r) => { if (!r.ok) throw new Error(`${r.status} ${url}`); return r.blob(); })
      .then((b) => createImageBitmap(b, { colorSpaceConversion: 'none', premultiplyAlpha: 'none', ...(flip && { imageOrientation: 'flipY' as const }) })).then(done, fail);
  }
}
export { PictureLoader };

const made = new Map<string, Texture>();
/** One texture for every room that uses the same picture. */
export function tile(name: string, picture: ImageBitmap, u: number, v: number, colour: boolean): Texture {
  let t = made.get(name);
  if (!t || t.image !== picture) {
    t = new Texture(picture); t.flipY = false; t.wrapS = t.wrapT = RepeatWrapping; t.repeat.set(u, v); t.anisotropy = 8;
    if (colour) t.colorSpace = SRGBColorSpace;
    t.needsUpdate = true; made.set(name, t);
  }
  return t;
}
export function baked(picture: ImageBitmap): Texture {
  const t = new Texture(picture); t.flipY = false; t.channel = 1; t.colorSpace = SRGBColorSpace; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}

const makers = new WeakMap<WebGLRenderer, PMREMGenerator>();
export function maker(gl: WebGLRenderer): PMREMGenerator {
  let m = makers.get(gl);
  if (!m) makers.set(gl, (m = new PMREMGenerator(gl)));
  return m;
}
/** What the room looks like from its middle, drawn beforehand: six faces in a row, a quarter as bright as in the room. */
export const EVEN = 4;
export function reflection(gl: WebGLRenderer, strip: ImageBitmap): Texture {
  const n = strip.height, faces = Array.from({ length: 6 }, (_, i) => { const c = document.createElement('canvas'); c.width = c.height = n; c.getContext('2d')!.drawImage(strip, -i * n, 0); return c; });
  const cube = new CubeTexture(faces); cube.colorSpace = SRGBColorSpace; cube.generateMipmaps = false; cube.needsUpdate = true;
  gl.initTexture(cube); const drawn = cube as { isRenderTargetTexture: boolean }; drawn.isRenderTargetTexture = true; // the faces were saved as the graphics card drew them
  const t = maker(gl).fromCubemap(cube).texture;
  drawn.isRenderTargetTexture = false; cube.dispose();
  return t;
}
