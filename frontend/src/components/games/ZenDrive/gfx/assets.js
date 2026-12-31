// Loads the art once, with progress, and hands back ready-to-use textures.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { LITE } from './shared.js';
import { stack } from './stack.js';
import { unpack } from './thin.js';

const BASE = `${import.meta.env?.BASE_URL ?? '/'}zendrive/`;
export const LAYERS = ['rocky_terrain_02', 'leafy_grass', 'rock_face_03', 'coast_sand_01', 'asphalt_04'];

async function pixels(name, size) {
  const response = await fetch(`${BASE}${name}`);
  if (!response.ok) throw new Error(`Missing game asset ${name}`);
  const bitmap = await createImageBitmap(await response.blob(), { colorSpaceConversion: 'none' });
  const canvas = new OffscreenCanvas(size, size), g = canvas.getContext('2d', { willReadFrequently: true });
  g.drawImage(bitmap, 0, 0, size, size); bitmap.close();
  return g.getImageData(0, 0, size, size).data;
}

async function textureArray(names, size, srgb, anisotropy, tick) {
  const data = new Uint8Array(size * size * 4 * names.length);
  await Promise.all(names.map(async (n, i) => { data.set(await pixels(n, size), i * size * size * 4); tick(); }));
  const t = new THREE.DataArrayTexture(data, size, size, names.length);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = anisotropy; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.needsUpdate = true;
  return t;
}

export async function loadAssets(renderer, { textureSize = 1024, onProgress = () => {} } = {}) {
  let done = 0; const total = 21, tick = () => onProgress(++done / total);
  // How many samples a slanted surface may take: dear on a built-in graphics chip, and Lite's picture is small.
  const aniso = Math.min(LITE.on ? 2 : 8, renderer.capabilities.getMaxAnisotropy());
  const loader = new GLTFLoader().setPath(BASE).setMeshoptDecoder(MeshoptDecoder);
  const textures = new THREE.TextureLoader().setPath(BASE);
  const tex = async (n, srgb, repeat = true) => { const t = await textures.loadAsync(n); t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = LITE.on ? 1 : 4; tick(); return t; };
  const gltf = async n => { const g = await loader.loadAsync(n); tick(); return g; };
  const [albedo, normal, car, trees, farA, farN, pine, oak, bush, barkPine, barkOak, carAO, weave, tread] = await Promise.all([
    textureArray(LAYERS.map(l => `${l}_a.webp`), textureSize, true, aniso, tick), textureArray(LAYERS.map(l => `${l}_n.webp`), textureSize, false, Math.min(4, aniso), tick),
    gltf('car.glb'), gltf('trees.glb'), tex('trees_far_a.webp', true, false), tex('trees_far_n.webp', false, false),
    tex('leaf_pine.webp', true, false), tex('leaf_oak.webp', true, false), tex('leaf_bush.webp', true, false), tex('bark_pine.webp', true), tex('bark_oak.webp', true),
    tex('car_ao.webp', false), tex('car_weave.webp', false), tex('car_tread.webp', false),
  ]);
  const treeBark = await fetch(`${BASE}lod/trees.bin`).then(r => (r.ok ? r.arrayBuffer() : null)).then(b => b && unpack(b)).catch(() => null), treeStack = stack(renderer, [pine, oak, bush, barkPine, barkOak], 512, { anisotropy: LITE.on ? 1 : 4 });
  const all = [albedo, normal, farA, farN, pine, oak, bush, barkPine, barkOak, carAO, weave, tread];
  carAO.flipY = weave.flipY = tread.flipY = false;
  return { albedo, normal, car, trees, farA, farN, leaves: { pine, cypress: pine, oak, bush }, barks: { pine: barkPine, cypress: barkPine, oak: barkOak, bush: barkOak }, carAO, weave, tread, treeBark, treeStack: treeStack.texture, dispose() { treeStack.dispose(); all.forEach(t => t.dispose()); } };
}
