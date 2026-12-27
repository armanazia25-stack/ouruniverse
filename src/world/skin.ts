import { type Mesh, MeshStandardMaterial, RepeatWrapping, type Texture, Vector2 } from 'three';
import { small } from './place';
import { lit } from './sun';

/** The vertices of a person hold: r how much hair is over the skin, g how open the place is to the light of the room, b how thin the flesh is. */
const PARS = 'varying vec3 vBody;';
const NOISE = `
float hash1( float n ) { return fract( sin( n * 127.1 ) * 43758.5453 ); }
float strand( float x ) { float i = floor( x ), f = fract( x ); return mix( hash1( i ), hash1( i + 1. ), f * f * ( 3. - 2. * f ) ); }`;

/** Light goes a little way into skin: edges of shadows turn warm, and thin ears glow against the sun. */
const GLOW = (dir: string, color: string) => `{
  float d = dot( geometryNormal, ${dir} ); vec3 soft = max( vec3( 0. ), ( vec3( d ) + vec3( .20, .09, .06 ) ) / vec3( 1.20, 1.09, 1.06 ) ) - max( d, 0. );
  reflectedLight.directDiffuse += max( soft, vec3( 0. ) ) * ${color} * RECIPROCAL_PI * diffuseColor.rgb;
  reflectedLight.directDiffuse += vBody.b * vBody.b * max( - d, 0. ) * vec3( .9, .22, .1 ) * ${color} * RECIPROCAL_PI * .55;
}`;
/** Hair shines in bands across its strands. */
const SHINE = (dir: string, color: string) => `{
  vec3 h = normalize( ${dir} + geometryViewDir ); float a = dot( normalize( along + geometryNormal * ( .10 + ( lock - .5 ) * .22 ) ), h ), b = dot( normalize( along + geometryNormal * ( - .12 + ( lock - .5 ) * .3 ) ), h ), open = smoothstep( - .2, .5, dot( geometryNormal, ${dir} ) );
  reflectedLight.directSpecular += open * ${color} * ( .05 * pow( max( 0., 1. - a * a ), 70. ) + .11 * vec3( 1., .62, .4 ) * pow( max( 0., 1. - b * b ), 18. ) * lock ) * vBody.g;
}`;

export function dress(mesh: Mesh, id: string, pores: Texture): void {
  const m = (mesh.material = (mesh.material as MeshStandardMaterial).clone()), name = m.name, skin = name === 'Skin', hair = /air/.test(name), long = name === 'Hair';
  m.vertexColors = true;
  if (m.alphaTest > 0) { m.alphaToCoverage = true; m.alphaTest = 0.35; }
  if (m.map) m.map.anisotropy = 8;
  if (skin) {
    m.color.setRGB(0.9, 0.76, 0.66); m.roughness = 0.82; m.envMapIntensity = 0.95;
    if (!small) { const t = pores.clone(); t.wrapS = t.wrapT = RepeatWrapping; t.repeat.set(17, 17); t.anisotropy = 8; t.needsUpdate = true; m.normalMap = t; m.normalScale = new Vector2(0.42, 0.42); }
  } else if (/Outfit/.test(name) && !m.normalMap && !small) { const t = pores.clone(); t.wrapS = t.wrapT = RepeatWrapping; t.repeat.set(26, 26); t.anisotropy = 8; t.needsUpdate = true; m.normalMap = t; m.normalScale = new Vector2(0.55, 0.55); }
  else if (/Eyelashes/.test(name) && id === 'zangar') m.opacity = 0.45;
  else if (/details/.test(name)) m.opacity = 0.7;
  else if (/Eyes/.test(name)) { m.roughness = 0.06; m.envMapIntensity = 1.3; }
  else if (hair) m.roughness = 0.6;
  // Her lipstick, a soft rose
  const lips = id === 'alia' ? '{ vec2 q = ( vMapUv - vec2( .909, .516 ) ) / vec2( .0135, .029 ); diffuseColor.rgb *= mix( vec3( 1. ), vec3( .80, .36, .40 ), smoothstep( 1., .72, length( q ) ) ); }' : '';
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${PARS}`).replace('#include <color_vertex>', '#include <color_vertex>\nvBody = color.rgb;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${PARS}${long ? NOISE : ''}`)
      .replace('#include <color_fragment>', skin ? 'diffuseColor.rgb = mix( diffuseColor.rgb, vec3( .020, .014, .011 ), smoothstep( .5, .95, vBody.r ) * .92 );' + lips
        : long ? 'float lock = .5 * strand( vMapUv.x * 210. + sin( vMapUv.y * 5. ) * 1.5 ) + .5 * strand( vMapUv.x * 640. ); diffuseColor.rgb *= .45 + 1.5 * lock * lock + .35 * strand( vMapUv.x * 38. );' : /details/.test(name) ? lips : '')
      .replace('#include <lights_fragment_begin>', `#include <lights_fragment_begin>
        ${long ? 'vec3 along = normalize( cross( cross( geometryNormal, dFdx( - vViewPosition ) * dFdy( vMapUv.x ) - dFdy( - vViewPosition ) * dFdx( vMapUv.x ) ), geometryNormal ) + vec3( 0., 1e-5, 0. ) );' : ''}
        #if NUM_DIR_LIGHTS > 0
          ${skin ? GLOW('directionalLights[ 0 ].direction', 'directionalLights[ 0 ].color') : long ? SHINE('directionalLights[ 0 ].direction', 'directionalLights[ 0 ].color') : ''}
        #endif
        reflectedLight.directDiffuse *= mix( .55, 1., vBody.g ); reflectedLight.directSpecular *= vBody.g;`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n${skin ? `if ( sun.color.r > .001 ) ${GLOW('sun.direction', 'sun.color')}` : long ? `if ( sun.color.r > .001 ) ${SHINE('sun.direction', 'sun.color')}` : ''}`)
      .replace('#include <aomap_fragment>', `reflectedLight.indirectDiffuse *= ${skin ? 'pow( vec3( vBody.g ), vec3( .8, 1.1, 1.2 ) )' : 'vBody.g'}; reflectedLight.indirectSpecular *= vBody.g * vBody.g;`);
  };
  m.customProgramCacheKey = () => `body${skin ? 1 : long ? 2 : /details/.test(name) ? 3 : 0}${id}`;
  lit(m, 'person');
  if (/trousers/.test(name)) { m.polygonOffset = true; m.polygonOffsetFactor = -3; m.polygonOffsetUnits = -40; }
}

/** The parts that matter for a shadow; teeth and lashes only cost time. */
export const casts = (name: string) => /^(Skin|Outfit|Shoes|Heels|Hair)/.test(name);
