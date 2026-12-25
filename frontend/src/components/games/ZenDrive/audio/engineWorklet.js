// Engines synthesised sample by sample: firing pulses run through two exhaust
// banks modelled as damped pipes. Cylinder count, pipe size, roughness and
// whine give each car its own voice. No recordings.
export const ENGINE_WORKLET = /* js */`
class ZenEngine extends AudioWorkletProcessor{
 static get parameterDescriptors(){return[{name:'rpm',defaultValue:800,automationRate:'k-rate'},{name:'load',defaultValue:0,automationRate:'k-rate'},{name:'cabin',defaultValue:0,automationRate:'k-rate'},{name:'cyl',defaultValue:6,automationRate:'k-rate'},{name:'size',defaultValue:1,automationRate:'k-rate'},{name:'rough',defaultValue:.35,automationRate:'k-rate'},{name:'whine',defaultValue:1,automationRate:'k-rate'}]}
 constructor(){super();this.p=0;this.r=800;this.l=0;this.amp=[1,.86,1.08,.92,1.05,.89,1.03,.9,1.06,.94,.98,.88];this.env=new Float32Array(12);this.ph=new Float32Array(12);this.last=new Int32Array(12);this.bank8=[0,0,1,0,1,1,0,1];
  this.d=[0,1].map(()=>({b:new Float32Array(4096),i:0,lp:0}));this.hp=0;this.hx=0;this.lp1=0;this.lp2=0;this.nl=0;this.pop=0;this.popLp=0;this.prev=0;this.il=0;this.tl=0;this.tl2=0;this.w=0;}
 process(_,out,par){const o=out[0],L=o[0],R=o[1]||o[0],tr=par.rpm[0],tl=par.load[0],cab=par.cabin[0],sr=sampleRate,cyl=Math.round(par.cyl[0]),size=par.size[0],rg=par.rough[0]/.35,wh=par.whine[0],lev=Math.sqrt(6/cyl);
  for(let n=0;n<L.length;n++){this.r+=(tr-this.r)*.0009;this.l+=(tl-this.l)*.0012;const rpm=this.r,load=this.l;this.w+=(Math.random()-.5)*.002;this.w*=.9995;
   this.p+=rpm/120/sr*(1+this.w*(rpm<1300?1.6:.35));if(this.p>=1)this.p-=1;let a=0,b=0;const white=Math.random()*2-1;
   for(let c=0;c<cyl;c++){const odd=cyl===8?this.bank8[c]:c%2;let q=this.p+c/cyl+(odd?.006*rg:0);q-=Math.floor(q);if(q<this.last[c]/1e6){this.env[c]=this.amp[c]*(.72+.28*Math.random());this.ph[c]=0;}this.last[c]=q*1e6;
    this.env[c]*=1-(.0042+rpm*.0000012);this.ph[c]+=(150+rpm*.021+load*40)/size/sr;const s=this.env[c]*(Math.sin(6.2832*this.ph[c])+white*(.10+.34*load)*rg)*(.30+.70*load)*lev;if(odd)a+=s;else b+=s;}
   if(this.l<.08&&this.prev>.35&&rpm>3600)this.pop=.5;this.prev+=(this.l-this.prev)*.00006;let pop=0;if(this.pop>.01){this.pop*=.99994;if(Math.random()<.0007)this.popLp=1.1*this.pop;pop=this.popLp*white;this.popLp*=.988;}
   const pipe=(k,x,len,fb)=>{const d=this.d[k],i=(d.i-len+4096)&4095;const y=d.b[i];d.lp+=(y-d.lp)*(.30+.32*load);const v=x-d.lp*fb;d.b[d.i]=v;d.i=(d.i+1)&4095;return v+d.lp*.6;};
   const k=sr/48000;let x=pipe(0,a+pop,Math.min(4000,(236*k*size)|0),.62)+pipe(1,b+pop*.7,Math.min(4000,(271*k*size)|0),.60);
   const drive=1.1+load*1.9;x=Math.tanh(x*drive)*.62;this.hx=x;this.hp+=(x-this.hp)*.0045;x-=this.hp;
   const cut=Math.min(.75,(.075+load*.24+rpm*.000034)*(1-cab*.62)/Math.sqrt(size));this.lp1+=(x-this.lp1)*cut;this.lp2+=(this.lp1-this.lp2)*Math.min(.9,cut*1.7);
   this.il+=(white-this.il)*.11;const intake=this.il*load*(.10+.10*Math.sin(6.2832*this.p*3))*Math.min(1,rpm/5200);
   this.tl+=rpm/60*9.2/sr;const whine=wh*Math.sin(6.2832*this.tl)*.010*Math.min(1,rpm/6000)*(.4+load);
   const y=this.lp2*(.55+.45*load)*(rpm<1200?.75:1)+intake+whine;L[n]=y;R[n]=y*.92+(this.lp1-this.lp2)*.16;}
  return true;}}
registerProcessor('zen-engine',ZenEngine);`;
