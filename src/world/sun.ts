import { Color, DepthTexture, DoubleSide, LessEqualCompare, LinearFilter, type Material, Matrix4, MeshBasicMaterial, OrthographicCamera, type Scene, UnsignedIntType, Vector3, type WebGLProgramParametersWithUniforms, type WebGLRenderer, WebGLRenderTarget } from 'three';
import { small } from './place';

/** The low evening sun that comes in through the two windows of the living room. It is drawn live, so furniture, people and folds of cloth throw real shadows. */
export const WAY = new Vector3(0.897, -0.35, -0.268).normalize();
const COLOR = new Color(1, 0.82, 0.6).multiplyScalar(2.9);

/** What is drawn into the two shadow pictures: things that stand still, and people. */
export const STILL = 3, MOVING = 4;
const SIZE = { still: small ? 1536 : 3072, moving: small ? 512 : 1024 };

const target = (n: number) => {
  const t = new WebGLRenderTarget(n, n), d = new DepthTexture(n, n, UnsignedIntType);
  d.compareFunction = LessEqualCompare; d.minFilter = d.magFilter = LinearFilter; t.depthTexture = d; t.texture.generateMipmaps = false;
  return t;
};
const still = target(SIZE.still), moving = target(SIZE.moving);

const eye = new OrthographicCamera(-6.3, 6.3, 4.2, -4.2, 0.5, 22);
eye.position.set(-6.95, 1.5, 5).addScaledVector(WAY, -11); eye.lookAt(-6.95, 1.5, 5); eye.updateMatrixWorld();
const toMap = new Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(eye.projectionMatrix).multiply(eye.matrixWorldInverse);

const uniforms = { uStill: { value: still.depthTexture }, uMoving: { value: moving.depthTexture }, uSunMap: { value: toMap }, uSunWay: { value: WAY.clone().negate() }, uSunColor: { value: COLOR } };
const flat = new MeshBasicMaterial({ side: DoubleSide, colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1.5, polygonOffsetUnits: 4 });

function draw(gl: WebGLRenderer, scene: Scene, layer: number, into: WebGLRenderTarget): void {
  const was = gl.getRenderTarget(), look = scene.overrideMaterial, back = scene.background;
  scene.overrideMaterial = flat; scene.background = null; eye.layers.set(layer);
  gl.setRenderTarget(into); gl.clear(); gl.render(scene, eye); gl.setRenderTarget(was);
  scene.overrideMaterial = look; scene.background = back;
}
/** Both pictures must exist before anything that asks them is drawn. */
export const openSun = (gl: WebGLRenderer) => { for (const t of [still, moving]) { const was = gl.getRenderTarget(); gl.setRenderTarget(t); gl.clear(); gl.setRenderTarget(was); } };
export const shadeStill = (gl: WebGLRenderer, scene: Scene) => draw(gl, scene, STILL, still);
export const shadeMoving = (gl: WebGLRenderer, scene: Scene) => draw(gl, scene, MOVING, moving);
export const noMoving = (gl: WebGLRenderer) => { const was = gl.getRenderTarget(); gl.setRenderTarget(moving); gl.clear(); gl.setRenderTarget(was); };

const PARS = (people: boolean) => `
varying vec3 vSunAt; uniform sampler2DShadow uStill, uMoving; uniform mat4 uSunMap; uniform vec3 uSunWay, uSunColor;
float sunAt( vec3 n ) {
  if ( vSunAt.x > -1.2 || vSunAt.x < -13. || vSunAt.z < .3 || vSunAt.z > 9.7 ) return 0.;
  vec3 p = ( uSunMap * vec4( vSunAt + n * .014, 1. ) ).xyz;
  if ( p.x < 0. || p.x > 1. || p.y < 0. || p.y > 1. ) return 0.;
  vec2 k = vec2( .0012, .0018 );
  float s = 0.;
  ${(small ? [[0, 0]] : [[0, 0], [1, 0.3], [-1, -0.3], [0.3, -1], [-0.3, 1], [0.7, 0.8], [-0.7, -0.8]]).map(([x, y], _, a) => `s += texture( uStill, vec3( p.xy + k * vec2( ${x!.toFixed(1)}, ${y!.toFixed(1)} ), p.z ) ) / ${a.length}.;`).join('\n  ')}
${!small ? `  if ( s > .001 ) s *= .5 * ( texture( uMoving, vec3( p.xy + k * .6, p.z${people ? ' - .0006' : ''} ) ) + texture( uMoving, vec3( p.xy - k * .6, p.z${people ? ' - .0006' : ''} ) ) );` : people ? '' : '  if ( s > .001 ) s *= texture( uMoving, p );'}
  return s;
}`;

/** Lets the sun fall on a surface. `cloth` lets part of it through. On a phone the shadow picture of people is too coarse for their own faces, so there it falls only on the room. */
export function lit<M extends Material>(m: M, kind: 'flat' | 'round' | 'person' = 'round', cloth = 0): M {
  const before = m.onBeforeCompile;
  m.onBeforeCompile = (s: WebGLProgramParametersWithUniforms, gl) => {
    before.call(m, s, gl); Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSunAt;').replace('#include <project_vertex>', '#include <project_vertex>\nvSunAt = ( modelMatrix * vec4( transformed, 1. ) ).xyz;');
    s.fragmentShader = s.fragmentShader.replace('void main() {', `${PARS(kind === 'person')}\nvoid main() {`);
    // The wall itself has no shine: which way it faces is read from the picture
    if (kind === 'flat') s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `
      { vec3 sunN = normalize( cross( dFdx( vSunAt ), dFdy( vSunAt ) ) ); if ( dot( sunN, cameraPosition - vSunAt ) < 0. ) sunN = - sunN;
        float face = dot( sunN, uSunWay ), much = max( face, 0. ) + ${cloth.toFixed(2)} * max( - face, 0. ); if ( much > 0. ) outgoingLight += diffuseColor.rgb * uSunColor * much * sunAt( face > 0. ? sunN : - sunN ); }
      #include <opaque_fragment>`);
    else s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_end>', `
      IncidentLight sun; sun.direction = normalize( ( viewMatrix * vec4( uSunWay, 0. ) ).xyz ); sun.visible = true;
      sun.color = PI * uSunColor * sunAt( inverseTransformDirection( nonPerturbedNormal, viewMatrix ) );
      if ( sun.color.r > .001 ) { RE_Direct( sun, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight ); }
      #include <lights_fragment_end>`);
  };
  const key = Object.hasOwn(m, 'customProgramCacheKey') ? m.customProgramCacheKey() : before.toString();
  m.customProgramCacheKey = () => `${key}sun${kind}${cloth}`;
  return m;
}
