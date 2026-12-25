import sharp from 'sharp'; import fs from 'fs';
const out=process.argv[2], T='../dl/';
const L=['rocky_terrain_02','leafy_grass','rock_face_03','coast_sand_01','asphalt_04'];
const S=1024;
await Promise.all(L.map(async t=>{
  const g=(k)=>sharp(`${T}src/${t}_${k}.jpg`).resize(S,S).removeAlpha().raw().toBuffer({resolveWithObject:true}).then(r=>({d:r.data,c:r.info.channels}));
  const [d,n,r,a]=await Promise.all(['Diffuse','nor_gl','Rough','AO'].map(g));
  const nr=Buffer.alloc(S*S*3), al=Buffer.alloc(S*S*3);
  for(let i=0;i<S*S;i++){ nr[i*3]=n.d[i*n.c]; nr[i*3+1]=n.d[i*n.c+1]; nr[i*3+2]=r.d[i*r.c]; const ao=.45+.55*a.d[i*a.c]/255; for(let k=0;k<3;k++) al[i*3+k]=d.d[i*d.c+k]*ao; }
  await sharp(al,{raw:{width:S,height:S,channels:3}}).webp({quality:78}).toFile(`${out}/${t}_a.webp`);
  await sharp(nr,{raw:{width:S,height:S,channels:3}}).webp({quality:82,smartSubsample:true}).toFile(`${out}/${t}_n.webp`);
}));
await sharp(T+'tex/i02.png').resize(1024).webp({quality:80}).toFile(out+'/car_ao.webp');
await sharp(T+'tex/i04.png').webp({lossless:true}).toFile(out+'/car_weave.webp');
await sharp(T+'tex/i12.png').webp({quality:90}).toFile(out+'/car_tread.webp');
