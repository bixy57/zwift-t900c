// Matières « ordinateur » : vraies photos de pierre, d'enduit, de pavés et de tuiles (Poly Haven, CC0) avec leur relief et leur brillance.
import * as THREE from 'three';
import { photo, sky } from '../velo/look';
import { weatherize } from '../velo/sky';

/** taille du motif en mètres, force du relief */
const PHOTOS = {
  pierre: [3, 1], enduit: [3.4, 0.8], paves: [2.5, 1.25],
} as const;
export type Photo = keyof typeof PHOTOS;
/** Les photos sont ramenées à cette clarté moyenne : une couleur divisée par elle ressort telle quelle. */
export const GRIS = 1 / 0.36;

const textures = new Map<string, { value: THREE.Texture }>();
function texture(name: string, srgb: boolean) {
  let u = textures.get(name);
  if (!u) {
    // gris moyen, relief plat et surface mate tant que la photo n'est pas là, ou si elle n'arrive jamais
    const px = srgb ? [162, 162, 162, 255] : [128, 128, 217, 255], t = new THREE.DataTexture(new Uint8Array(px), 1, 1);
    if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true;
    const v: { value: THREE.Texture } = (u = { value: t }); textures.set(name, u);
    const p = photo(name, srgb, () => { v.value = p; });
    p.anisotropy = 16;
  }
  return u;
}

const BRUIT = `float mHash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float mBruit(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(mHash(i), mHash(i + vec2(1.0, 0.0)), f.x), mix(mHash(i + vec2(0.0, 1.0)), mHash(i + vec2(1.0, 1.0)), f.x), f.y); }`;

/**
 * Pose une photo sur une matière d'après la position dans le monde : pas besoin de coordonnées de texture.
 * `mur` : les coordonnées de texture disent la hauteur au-dessus du sol et la distance sous le toit, pour salir le pied et le haut.
 */
export function habille<T extends THREE.MeshStandardMaterial | THREE.MeshLambertMaterial>(m: T, nom: Photo, o: { mur?: boolean; sol?: boolean; gain?: number } = {}) {
  const [size, relief] = PHOTOS[nom], before = m.onBeforeCompile, was = before.toString();
  if (o.mur) m.defines = { ...m.defines, USE_UV: '' };
  const hook = (s: THREE.WebGLProgramParametersWithUniforms, r: THREE.WebGLRenderer) => {
    before.call(m, s, r);
    s.uniforms.mCol = texture(nom, true); s.uniforms.mRel = texture(`${nom}-n`, false);
    s.vertexShader = `varying vec3 mPos; varying vec3 mNor;\n${s.vertexShader}`.replace('#include <project_vertex>', `#include <project_vertex>
      mPos = (modelMatrix * vec4(transformed, 1.0)).xyz; mNor = mat3(modelMatrix) * objectNormal;`);
    s.fragmentShader = `uniform sampler2D mCol; uniform sampler2D mRel; varying vec3 mPos; varying vec3 mNor; vec3 mT; vec3 mB; vec3 mN; vec3 mR; float mLoin; ${BRUIT}\n${s.fragmentShader}`
      .replace('#include <color_fragment>', `#include <color_fragment>
        mN = normalize(mNor);
        ${o.sol ? 'mT = vec3(1.0, 0.0, 0.0); mB = vec3(0.0, 0.0, -1.0);' : 'mT = abs(mN.y) > 0.97 ? vec3(1.0, 0.0, 0.0) : normalize(cross(vec3(0.0, 1.0, 0.0), mN)); mB = cross(mN, mT);'}
        {
          vec2 q = vec2(dot(mPos, mT), dot(mPos, mB)), g = q / ${size.toFixed(2)};
          mLoin = 1.0 - smoothstep(45.0, 160.0, distance(cameraPosition, mPos));
          mR = texture2D(mRel, g).xyz;
          diffuseColor.rgb *= texture2D(mCol, g).rgb${o.gain ? ` * ${o.gain.toFixed(2)}` : ''};
          float grand = mBruit(q * 0.21) * 0.6 + mBruit(q * 0.77 + 3.1) * 0.4;
          diffuseColor.rgb *= ${o.mur ? '0.78 + 0.42' : '0.84 + 0.32'} * grand;
          ${o.mur ? `
          float pied = 1.0 - smoothstep(0.05, 1.3, vUv.x + 0.55 * mBruit(vec2(q.x * 1.7, 0.0)));
          float coule = (1.0 - smoothstep(0.0, 3.2, vUv.y)) * smoothstep(0.42, 0.85, mBruit(vec2(q.x * 2.3, q.y * 0.16)));
          diffuseColor.rgb *= mix(vec3(1.0), vec3(0.62, 0.60, 0.57), clamp(pied * 0.75 + coule * 0.5, 0.0, 1.0));` : ''}
        }`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = clamp(mR.z * ${o.sol ? '1.0' : '1.08'}, 0.25, 1.0);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec2 e = (mR.xy * 2.0 - 1.0) * ${relief.toFixed(2)} * mLoin; normal = normalize(normal + (viewMatrix * vec4(mT * e.x + mB * e.y, 0.0)).xyz); }`);
  };
  hook.toString = () => `mat-${nom}${o.mur ? 'm' : ''}${o.sol ? 's' : ''}|${was}`;
  m.onBeforeCompile = hook; m.customProgramCacheKey = () => hook.toString();
  return m;
}

/** Pierre des monuments : la photo s'ajoute au dessin des fenêtres, le jaune se calme un peu. */
export const monument = (m: THREE.MeshLambertMaterial) => { m.color.set('#e2e4ee'); habille(m, 'pierre', { gain: GRIS * 1.12 }); };

const std = (o: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0, envMapIntensity: 0.45, ...o });
const lay = (f: number) => ({ polygonOffset: true, polygonOffsetFactor: f, polygonOffsetUnits: f });
let palette: ReturnType<typeof melange> | undefined;
function melange() {
  const m = {
    pierre: habille(std(), 'pierre', { mur: true }), enduit: habille(std(), 'enduit', { mur: true }),
    /** bois peint, fer forgé, zinc */
    peint: std({ roughness: 0.5, envMapIntensity: 0.7, side: THREE.DoubleSide }),
    verre: std({ roughness: 0.05, metalness: 0.55, envMapIntensity: 1.35 }),
    /** vitres d'une pièce éclairée le soir */
    allume: std({ roughness: 0.05, metalness: 0.55, envMapIntensity: 1.35, emissive: '#ffb866', emissiveIntensity: 0 }),
    lampe: new THREE.MeshBasicMaterial({ color: '#e9e6da' }),
    paves: habille(std(lay(-2.6)), 'paves', { sol: true }), pavesBord: habille(std(lay(-1)), 'paves', { sol: true }),
  };
  for (const k of ['pierre', 'enduit', 'peint'] as const) weatherize(m[k]);
  weatherize(m.paves, true); weatherize(m.pavesBord, true);
  return m;
}
/** Matières partagées par tout le décor : créées une fois, jamais détruites avec un quartier. */
let heure = 'day';
export function matieres() { if (!palette) { palette = melange(); nuit(heure); } return palette; }
export function nuit(time: string) {
  heure = time; if (!palette) return;
  const on = time === 'night' || time === 'evening';
  palette.allume.emissiveIntensity = time === 'night' ? 0.7 : on ? 0.35 : 0;
  palette.lampe.color.set(on ? '#ffcf8a' : '#e9e6da').multiplyScalar(on ? 2.2 : 1);
}

/** À appeler tôt : les photos arrivent pendant que les rues se construisent. */
export function precharge() { for (const n of Object.keys(PHOTOS)) { texture(n, true); texture(`${n}-n`, false); } }

/** Vieille ville de Metz, autour de la cathédrale et de la place Saint-Louis : rues en pavés de grès, sans trottoir. */
export const vieuxMetz = (lat: number, lon: number) => lat > 49.1158 && lat < 49.1222 && lon > 6.1705 && lon < 6.1822;

/** Ce que reflètent les vitres et les pavés : le ciel du moment, une ligne de toits et un sol clair. */
export class Reflets {
  private gen: THREE.PMREMGenerator; private cible?: THREE.WebGLRenderTarget; private scene = new THREE.Scene(); private boule: THREE.Mesh;
  constructor(r: THREE.WebGLRenderer) {
    this.gen = new THREE.PMREMGenerator(r);
    const m = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, uniforms: { ...sky },
      vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform vec3 uTop; uniform vec3 uLow; uniform vec3 uSun; uniform vec3 uSunC; varying vec3 d;
        void main(){ vec3 n = normalize(d); float a = atan(n.z, n.x), toits = 0.16 + 0.07 * step(0.0, sin(a * 7.0)) + 0.05 * step(0.3, sin(a * 17.0 + 1.0));
          vec3 ciel = mix(uLow, uTop, smoothstep(0.0, 0.8, n.y)) + uSunC * pow(max(dot(n, uSun), 0.0), 60.0) * 2.0;
          vec3 mur = uLow * vec3(0.50, 0.44, 0.34), sol = uLow * vec3(0.30, 0.29, 0.27);
          gl_FragColor = vec4(n.y > toits ? ciel : mix(sol, mur, smoothstep(-0.04, 0.02, n.y)), 1.0); }`,
    });
    this.boule = new THREE.Mesh(new THREE.SphereGeometry(10, 48, 24), m); this.scene.add(this.boule);
  }
  maj() { const old = this.cible; this.cible = this.gen.fromScene(this.scene, 0, 0.1, 50); old?.dispose(); return this.cible.texture; }
}
