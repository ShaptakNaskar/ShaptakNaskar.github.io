// Engines synthesised sample by sample: firing pulses run through two exhaust
// banks modelled as damped pipes. Cylinder count, pipe size, roughness and
// whine give each car its own voice.
//
// A car may also have a recording of a real engine: a few steady loops at known revs. A loop that simply repeats is heard
// as a thump once a second, so the player keeps jumping to another part of it, at random, between places worked out
// beforehand that sound alike and are at the same point of the engine's cycle. Outside the recorded revs the
// synthesised engine takes over: at idle if no idle was recorded, partly near the limiter. `idle` lets more of a good idle through.
export const ENGINE_WORKLET = /* js */`
const REC=2.45;
class ZenEngine extends AudioWorkletProcessor{
 static get parameterDescriptors(){return[{name:'rpm',defaultValue:800,automationRate:'k-rate'},{name:'load',defaultValue:0,automationRate:'k-rate'},{name:'cabin',defaultValue:0,automationRate:'k-rate'},{name:'cyl',defaultValue:6,automationRate:'k-rate'},{name:'size',defaultValue:1,automationRate:'k-rate'},{name:'rough',defaultValue:.35,automationRate:'k-rate'},{name:'whine',defaultValue:1,automationRate:'k-rate'}]}
 constructor(){super();this.p=0;this.r=800;this.l=0;this.amp=[1,.86,1.08,.92,1.05,.89,1.03,.9,1.06,.94,.98,.88];this.env=new Float32Array(12);this.ph=new Float32Array(12);this.last=new Int32Array(12);this.bank8=[0,0,1,0,1,1,0,1];
  this.d=[0,1].map(()=>({b:new Float32Array(4096),i:0,lp:0}));this.hp=0;this.hx=0;this.lp1=0;this.lp2=0;this.nl=0;this.pop=0;this.popLp=0;this.prev=0;this.il=0;this.tl=0;this.tl2=0;this.w=0;this.rec=null;this.on=0;this.rl=0;this.mix=0;this.port.onmessage=e=>{const m=e.data;this.rec=m&&{x:m.samples,k:m.scale,idle:m.idle||0,g:m.gain||1,lv:m.levels.map(v=>({rpm:v.rpm,a:v.at,n:v.len,f:v.fade,j:v.joints,b:v.beat,o:v.first,p:Math.random()*v.len,q:0,c:1,w:0,t:0,wait:0}))};if(!m)this.on=0;};}
 // One sample of a loop. p is where it plays; while t<1 the old place q fades out under it.
 read(v,at){const r=this.rec;at-=Math.floor(at/v.n)*v.n;const u=(v.a+at)*r.k,i=u|0,f=u-i,x=r.x;return x[i]*(1-f)+(x[i+1]||0)*f;}
 play(v,step){let y;if(v.t<1){const g=v.t,h=1-g;y=(this.read(v,v.p)*g+this.read(v,v.q)*h)/Math.sqrt(g*g+h*h+2*g*h*v.c);v.t+=step/v.f;v.q+=step;}else y=this.read(v,v.p);
  const was=v.p;v.p+=step;if(v.p>=v.n)v.p-=v.n;v.wait-=1/sampleRate;
  if(v.wait<=0&&v.t>=1)for(const [from,to] of v.j)if(was<=from&&was+step>from){const pick=to[(Math.random()*to.length)|0];v.q=v.p;v.p=pick[0]+(v.p-from);v.c=pick[1];v.t=0;v.wait=.18+.3*Math.random();break;}
  return y;}

 process(_,out,par){const o=out[0],L=o[0],R=o[1]||o[0],tr=par.rpm[0],tl=par.load[0],cab=par.cabin[0],sr=sampleRate,cyl=Math.round(par.cyl[0]),size=par.size[0],rg=par.rough[0]/.35,wh=par.whine[0],lev=Math.sqrt(6/cyl);
  // How much of the recording to use, and which two loops, decided once per block and glided across it.
  const rec=this.rec,N=L.length,m0=this.mix;let act=null;this.on+=((rec?1:0)-this.on)*.03;
  if(rec){const V=rec.lv,q=this.r,ss=(a,b)=>{const t=Math.min(1,Math.max(0,(q-a)/(b-a)));return t*t*(3-2*t);},lo=V[0].rpm,hi=V[V.length-1].rpm;this.mix=this.on*ss(lo*.72,lo)*(1-.65*ss(hi,hi*1.42));
   act=[];for(let i=0;i<V.length;i++){const v=V[i];let w=1;if(i&&q<v.rpm)w=Math.max(0,Math.log(q/V[i-1].rpm)/Math.log(v.rpm/V[i-1].rpm));if(i<V.length-1&&q>v.rpm)w=Math.max(0,Math.log(V[i+1].rpm/q)/Math.log(V[i+1].rpm/v.rpm));v.w1=w;}
   // Two loops at once must fire together, or they cancel at some revs and boom at others.
   let lead=null;for(const v of V)if(v.w>0&&(!lead||v.w>lead.w))lead=v;for(const v of V){if(v.w1>0&&v.w<=0&&lead){const beat=(lead.p-lead.o)/lead.b;v.p=v.o+(beat-Math.floor(beat)+Math.floor(Math.random()*(v.n/v.b-2)))*v.b;v.t=1;v.wait=.1+.3*Math.random();}v.d=(v.w1-v.w)/N;if(v.w1>0||v.w>0)act.push(v);}
  }else this.mix=0;const dm=(this.mix-m0)/N,real=m0>0||this.mix>0,synth=m0<.999||this.mix<.999;
  for(let n=0;n<N;n++){this.r+=(tr-this.r)*.0009;this.l+=(tl-this.l)*.0012;const rpm=this.r,load=this.l;this.w+=(Math.random()-.5)*.002;this.w*=.9995;
   this.p+=rpm/120/sr*(1+this.w*(rpm<1300?1.6:.35));if(this.p>=1)this.p-=1;
   let zz=0;const mx=m0+dm*n;if(real&&act){let s=0;for(let i=0;i<act.length;i++){const v=act[i];v.w+=v.d;s+=v.w*this.play(v,rpm/v.rpm*44100/sr);}const lazy=rec.idle*(1-load)*(1-load),c=Math.min(.9,(.10+lazy+.75*load)*(1-cab*.55)*44100/sr);this.rl+=(s-this.rl)*c;zz=this.rl*REC*rec.g*(.10+lazy+.55*load+.35*load*load)*(.55+.45*Math.min(1,rpm/6500));}
   if(!synth){L[n]=zz;R[n]=zz*.94;continue;}
   let a=0,b=0;const white=Math.random()*2-1;
   for(let c=0;c<cyl;c++){const odd=cyl===8?this.bank8[c]:c%2;let q=this.p+c/cyl+(odd?.006*rg:0);q-=Math.floor(q);if(q<this.last[c]/1e6){this.env[c]=this.amp[c]*(.72+.28*Math.random());this.ph[c]=0;}this.last[c]=q*1e6;
    this.env[c]*=1-(.0042+rpm*.0000012);this.ph[c]+=(150+rpm*.021+load*40)/size/sr;const s=this.env[c]*(Math.sin(6.2832*this.ph[c])+white*(.10+.34*load)*rg)*(.30+.70*load)*lev;if(odd)a+=s;else b+=s;}
   if(this.l<.08&&this.prev>.35&&rpm>3600)this.pop=.5;this.prev+=(this.l-this.prev)*.00006;let pop=0;if(this.pop>.01){this.pop*=.99994;if(Math.random()<.0007)this.popLp=1.1*this.pop;pop=this.popLp*white;this.popLp*=.988;}
   const pipe=(k,x,len,fb)=>{const d=this.d[k],i=(d.i-len+4096)&4095;const y=d.b[i];d.lp+=(y-d.lp)*(.30+.32*load);const v=x-d.lp*fb;d.b[d.i]=v;d.i=(d.i+1)&4095;return v+d.lp*.6;};
   const k=sr/48000;let x=pipe(0,a+pop,Math.min(4000,(236*k*size)|0),.62)+pipe(1,b+pop*.7,Math.min(4000,(271*k*size)|0),.60);
   const drive=1.1+load*1.9;x=Math.tanh(x*drive)*.62;this.hx=x;this.hp+=(x-this.hp)*.0045;x-=this.hp;
   const cut=Math.min(.75,(.075+load*.24+rpm*.000034)*(1-cab*.62)/Math.sqrt(size));this.lp1+=(x-this.lp1)*cut;this.lp2+=(this.lp1-this.lp2)*Math.min(.9,cut*1.7);
   this.il+=(white-this.il)*.11;const intake=this.il*load*(.10+.10*Math.sin(6.2832*this.p*3))*Math.min(1,rpm/5200);
   this.tl+=rpm/60*9.2/sr;const whine=wh*Math.sin(6.2832*this.tl)*.010*Math.min(1,rpm/6000)*(.4+load);
   const y=this.lp2*(.55+.45*load)*(rpm<1200?.75:1)+intake+whine,gs=real?Math.sqrt(1-mx*mx):1,gr=mx;L[n]=y*gs+zz*gr;R[n]=(y*.92+(this.lp1-this.lp2)*.16)*gs+zz*.94*gr;}
  if(act)for(const v of act)v.w=v.w1;return true;}}
registerProcessor('zen-engine',ZenEngine);`;
