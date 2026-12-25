import { NodeIO } from '@gltf-transform/core'; import { ALL_EXTENSIONS } from '@gltf-transform/extensions'; import { weld, meshopt } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer'; import sharp from 'sharp'; await MeshoptEncoder.ready;
const [d, out] = process.argv.slice(2);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read(`${d}/trees.glb`); await doc.transform(weld(), meshopt({ encoder: MeshoptEncoder, level: 'high' })); await io.write(`${out}/trees.glb`, doc);
const bleed = async (f, o, bg, q, w) => { const im = sharp(`${d}/${f}`).resize(w); const { data, info } = await im.ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  for (let i = 0; i < data.length; i += 4) { const a = data[i+3] / 255, k = Math.min(1, a * 1.6); for (let c = 0; c < 3; c++) data[i+c] = data[i+c] * k + bg[c] * (1 - k); }
  await sharp(data, { raw: info }).webp({ quality: q, alphaQuality: 90, exact: true }).toFile(`${out}/${o}`); };
await Promise.all([ bleed('impostor_a.png', 'trees_far_a.webp', [58,78,32], 84), bleed('impostor_n.png', 'trees_far_n.webp', [128,190,128], 84),
  bleed('pine_leaf.png', 'leaf_pine.webp', [84,108,40], 84), bleed('oak_leaf.png', 'leaf_oak.webp', [96,140,52], 84), bleed('bush_leaf.png', 'leaf_bush.webp', [70,120,48], 84),
  sharp(`${d}/pine_bark.png`).removeAlpha().webp({ quality: 74 }).toFile(`${out}/bark_pine.webp`), sharp(`${d}/oak_bark.png`).removeAlpha().webp({ quality: 74 }).toFile(`${out}/bark_oak.webp`) ]);
