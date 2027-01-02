// Materials for land, road, sea and roadside metal.
import * as THREE from 'three';
import { U, patch } from './shared.js';

export const V_WORLD = 'varying vec3 vWp;';
export const V_WORLD_POST = 'vec4 wq=vec4(transformed,1.);\n#ifdef USE_INSTANCING\nwq=instanceMatrix*wq;\n#endif\nvWp=(modelMatrix*wq).xyz;';

/** The car's own lights, evaluated per pixel with a real low-beam cut-off. */
export const HEADLIGHTS = /* glsl */`
varying vec3 vWp;
vec3 carLight(vec3 wp,vec3 n){vec3 c=vec3(0.);
 if(uHead>0.){vec3 r=normalize(cross(vec3(0.,1.,0.),uCarDir)),u=cross(uCarDir,r);vec3 p=wp-(uCarPos+uCarDir*uCarSize.x+u*uCarSize.y);float z=dot(p,uCarDir);

#ifdef LITE
  if(dot(p,p)<62500.) // past 250 m less than a hundredth is left
#endif
  if(z>.05){float d2=dot(p,p);vec2 a=vec2(dot(p,r),dot(p,u))/z;float side=a.x+.035;float low=smoothstep(.022,-.030,a.y-.012*smoothstep(0.,-.2,side));
   float wide=exp(-a.x*a.x*2.6)*smoothstep(-.55,-.07,a.y)*.42,hot=exp(-a.x*a.x*17.)*exp(-(a.y+.035)*(a.y+.035)*150.)*1.5;
   float two=.75+.25*smoothstep(.0,.22,abs(a.x)/(1.+z*.03));float e=(wide+hot)*(low+.028)*two*uHead/(d2*.0016+1.+z*.012);float nl=max(dot(n,-normalize(p)),0.);nl=sqrt(nl);e=min(e,2.6+.05*z);c+=vec3(1.,.93,.80)*e*nl;}}
 if(uTail>0.){vec3 p=wp-(uCarPos-uCarDir*uCarSize.z+vec3(0.,.75,0.));float back=max(dot(normalize(p),-uCarDir),0.);c+=vec3(1.,.035,.02)*uTail*(.2+back)*max(dot(n,-normalize(p)),.12)/(dot(p,p)*.55+.8);}
 if(uLampOn>0.)for(int i=0;i<4;i++){vec3 p=wp-uLampAt[i].xyz;float d2=dot(p,p);if(uLampAt[i].w<=0.||d2>4900.)continue;vec3 q=p/sqrt(d2);float fw=dot(q,uLampTo[i].xyz);float nl=sqrt(max(dot(n,-q),0.));
  c+=vec3(1.,.90,.74)*uLampAt[i].w*uLampOn*smoothstep(.80,.985,fw)*smoothstep(.10,-.03,q.y)*nl/(1.+d2*.010);c+=vec3(1.,.04,.02)*uLampTo[i].w*uLampOn*max(-fw,0.)*max(dot(n,-q),.1)/(1.+d2*.45);}
 return c;}
`;
/** The same lights worked out at the corners of a shape: for leaves, too small for the difference to show. */
export const CORNER_LIGHTS = `\n#if defined(LITE) || defined(VERTEX_LEAF)\nuniform float uHead,uTail,uLampOn;uniform vec4 uLampAt[4],uLampTo[4],uCarSize;uniform vec3 uCarPos,uCarDir,uAmbient,uKeyColor,uKeyDir;varying vec3 vCarL,vAmb;\n${HEADLIGHTS.replace('varying vec3 vWp;', '')}\n#endif\n`;
export const APPLY_LIGHTS = 'reflectedLight.directDiffuse+=diffuseColor.rgb*carLight(vWp,inverseTransformDirection(normal,viewMatrix));';

const LAYERED = /* glsl */`
precision highp sampler2DArray; uniform sampler2DArray tA,tN;
vec3 nz(vec2 e){vec2 q=e*2.-1.;return vec3(q,sqrt(max(0.,1.-dot(q,q))));}
struct Mat{vec3 a;vec3 n;float r;};
Mat take(vec2 uv,float l,vec2 dx,vec2 dy){Mat m;m.a=textureGrad(tA,vec3(uv,l),dx,dy).rgb;
#ifdef LITE
 m.n=vec3(0.,0.,1.);m.r=.85;return m;
#endif
 vec3 t=textureGrad(tN,vec3(uv,l),dx,dy).rgb;m.n=nz(t.xy);m.r=t.z;return m;}
void add(inout Mat o,Mat m,float w){o.a+=m.a*w;o.n+=m.n*w;o.r+=m.r*w;}
`;

export function createGroundMaterials(assets) {
  const uniforms = { tA: { value: assets.albedo }, tN: { value: assets.normal } };

  // --- Land -------------------------------------------------------------------
  const land = patch(new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 }), 'zd-land', {
    uniforms, dull: true, soft: true,
    vPars: `${V_WORLD} attribute vec3 aMask;attribute vec4 aField;varying vec4 vField;varying vec3 vMask,vWn;`, vPost: `${V_WORLD_POST} vMask=aMask;vField=aField; vWn=normal;`,
    fPars: `${HEADLIGHTS}${LAYERED} varying vec3 vMask,vWn;varying vec4 vField; vec3 gN; float gR; float gAO;`,
    fMap: /* glsl */`
     vec3 wn=normalize(vWn);vec2 p=vWp.xz;float dist=distance(cameraPosition,vWp);
     vec4 n1=texture2D(uNoise,p/256.),n2=texture2D(uNoise,p/64.+.37),n0=texture2D(uNoise,p/1024.);
     float slope=1.-wn.y;float patchy=n1.r*.55+n2.g*.45;
     float rock=smoothstep(.20,.34,slope+(n2.b-.5)*.13);
     float sand=smoothstep(4.2,1.8,vWp.y+(n2.r-.5)*2.6)*(1.-rock*.7);
     float gravel=clamp(vMask.x*1.35-(n2.g-.42)*1.1,0.,1.)*smoothstep(.0,.22,vMask.x);sand=max(sand,gravel*(1.-rock));
     float dry=smoothstep(.44,.74,patchy*.8+max(vMask.y,0.)*.40);
     Mat m;m.a=vec3(0.);m.n=vec3(0.);m.r=0.;vec2 dx=dFdx(p),dy=dFdy(p);float far=smoothstep(30.,170.,dist);
     float wR=rock,wS=(1.-wR)*sand,wG=(1.-wR)*(1.-sand),wD=wG*dry;wG-=wD;
     if(wG>.01){Mat a=take(p/4.,0.,dx/4.,dy/4.);if(far>.01){Mat b=take(p.yx/32.,0.,dx.yx/32.,dy.yx/32.);a.a=mix(a.a,b.a,far*.75);a.n=mix(a.n,vec3(0.,0.,1.),far*.6);}add(m,a,wG);}
     if(wD>.01){Mat a=take(p/4.,1.,dx/4.,dy/4.);if(far>.01){Mat b=take(p.yx/32.+.2,1.,dx.yx/32.,dy.yx/32.);a.a=mix(a.a,b.a,far*.75);a.n=mix(a.n,vec3(0.,0.,1.),far*.6);}add(m,a,wD);}
     if(wS>.01){Mat a=take(p/4.,3.,dx/4.,dy/4.);a.a*=mix(vec3(1.05,1.,.92),vec3(.92,.92,.95),vMask.x);add(m,a,wS);}
     // Grass is coloured by the meadow, not the photo: the texture only supplies detail.
     if(wG+wD>.01){float lum=dot(m.a,vec3(.3,.6,.1))/max(wG+wD,.01);vec3 meadow=mix(vec3(.062,.088,.024),vec3(.165,.135,.056),dry)*(.62+.75*n1.g);m.a+=(wG+wD)*(mix(m.a/max(wG+wD,.01),meadow*(.45+lum*4.2),.78)-m.a/max(wG+wD,.01));}
     // Fields: the crop's own colour, with furrows that run along the road, and the texture for detail.
     if(vField.a>.02){float w=smoothstep(.02,.42,vField.a)*(wG+wD),fur=smoothstep(.55,1.,vField.a/max(smoothstep(.02,.42,vField.a),.01));vec3 crop=vField.rgb*vField.rgb;float lum=dot(m.a,vec3(.3,.6,.1))/max(wG+wD,.01);
      float line=sin(p.x*3.2214)*.5+.5;line=mix(line,.5,smoothstep(25.,120.,dist));crop*=mix(1.,.45+1.1*line,fur*.8)*(.74+.52*n1.g)*(.86+.28*n2.r);m.a=mix(m.a,(wG+wD)*crop*(.55+lum*3.4),w);}
     vec3 bend=vec3(0.);
     // Slopes are taken outside the block: inside it, Direct3D does the whole block everywhere.
     vec3 wx=dFdx(vWp),wy=dFdy(vWp);vec2 sv=vec2(vWp.y*.021+n1.r*.12,p.x*.0007+p.y*.0007),svx=dFdx(sv),svy=dFdy(sv);
     if(wR>.01){bool zx=abs(wn.x)>abs(wn.z);vec2 q=zx?vWp.zy:vWp.xy;vec2 rx=zx?wx.zy:wx.xy,ry=zx?wy.zy:wy.xy;Mat a=take(q/8.,2.,rx/8.,ry/8.);Mat b=take(q/64.+.3,2.,rx/64.,ry/64.);a.a=mix(a.a,b.a,.45)*1.05;a.n=normalize(a.n+vec3(b.n.xy*.8,0.));
       float strata=textureGrad(uNoise,sv,svx,svy).r;a.a*=mix(vec3(.72,.70,.70),vec3(1.16,1.08,.96),strata);
       a.a=mix(a.a,a.a*vec3(.62,.72,.42),smoothstep(.55,.35,slope)*.6);bend=zx?vec3(0.,a.n.y,a.n.x):vec3(a.n.x,a.n.y,0.);add(m,a,wR);}
     // Colour drifts at every scale so no tile is ever recognisable.
     vec3 tint=mix(vec3(.62,.74,.52),vec3(1.02,.98,.66),n1.g);tint*=.78+.44*n0.r;tint*=.84+.32*n2.r;m.a*=mix(mix(vec3(1.),tint,.45),vec3(.62+.28*n1.r),wS+wR*.6);
     float wood=vMask.z*(1.-rock)*smoothstep(240.,700.,dist);m.a=mix(m.a,vec3(.028,.040,.018)*(.7+.6*n2.g),wood*.8);
     {float snow=smoothstep(.02,.65,-vMask.y+(n2.r-.5)*.5+(n1.b-.5)*.35)*smoothstep(.46,.22,slope);snow*=smoothstep(-.01,-.12,vMask.y);m.a=mix(m.a,vec3(.62,.66,.72)*(.90+.14*n2.g),snow);m.r=mix(m.r,.62,snow);m.n=mix(m.n,vec3(0.,0.,1.),snow*.75);}
     // Spray line: rock and sand go dark and glossy at the water.
     float swash=.55+.45*sin(uTime*.55+n1.r*9.);float wetS=smoothstep(1.7+swash*.7,.5,vWp.y+(n2.g-.5)*1.1);float wet=max(wetS,uWet*.75);m.a*=mix(1.,.46,wet);
     diffuseColor.rgb=m.a;gR=mix(m.r,.22,wet*.85);gAO=1.;
     vec3 t2=vec3(m.n.x,0.,m.n.y)*(1.-rock)+bend*rock;gN=normalize(wn+t2*mix(1.0,.35,far));`,
    fNormal: 'normal=normalize((viewMatrix*vec4(gN,0.)).xyz);', fRough: 'roughnessFactor=gR;', fLight: APPLY_LIGHTS,
  });

  // --- Tarmac -----------------------------------------------------------------
  const road = patch(new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }), 'zd-road', {
    uniforms, soft: true,
    vPars: `${V_WORLD} attribute vec3 aRoad; varying vec3 vRoad;varying vec3 vWn;`, vPost: `${V_WORLD_POST} vRoad=aRoad;vWn=normal;`, // lateral, distance, solid-centre
    fPars: `${HEADLIGHTS}${LAYERED} varying vec3 vRoad,vWn; vec3 gN; float gR,gMirror; float line(float d,float w,float fw){return smoothstep(w+fw,w-fw,abs(d));}`,
    fMap: /* glsl */`
     vec2 p=vWp.xz,q=vRoad.xy;float d=q.x,s=q.y;float dist=distance(cameraPosition,vWp);vec2 dx=dFdx(p),dy=dFdy(p);
     vec4 n1=texture2D(uNoise,q/vec2(48.,48.)),n2=texture2D(uNoise,p/16.),n3=texture2D(uNoise,vec2(d/9.6,s/384.));
     Mat a=take(p/2.,4.,dx/2.,dy/2.);Mat b=take(p.yx/16.,4.,dx.yx/16.,dy.yx/16.);
     vec3 col=mix(a.a,b.a,.4);col=mix(vec3(dot(col,vec3(.33))),col,.5)*vec3(.30,.305,.325);
     col*=.80+.42*n1.r;
     float lane=abs(abs(d)-1.95);float track=exp(-pow((lane-.78)*3.2,2.));col*=1.-.20*track*(.5+n3.r);float oil=exp(-lane*lane*7.);col*=1.-.15*oil*n3.g;
     // Resurfaced panels and sealed cracks.
     float pn=texture2D(uNoise,vec2(floor(s/27.)*.137,step(0.,d)*.31+.1)).a;float panel=step(.70,pn);col*=1.-.20*panel;
     float ck=abs(texture2D(uNoise,q*vec2(.021,.013)+.11).r-.5);float crack=smoothstep(.007,.002,ck)*smoothstep(.50,.62,n1.g)*(1.-panel);col*=1.-.62*crack;
     float fw=max(fwidth(d)*.7,.004);float wear=smoothstep(.16,.52,n2.g*.6+n1.b*.55);
     float dash=smoothstep(.0,.06,fract(s/12.)*12.)*smoothstep(4.06,4.,fract(s/12.)*12.);dash=mix(dash,.34,smoothstep(120.,320.,dist));
     float centre=mix(line(d,.055,fw)*dash,max(line(d-.11,.05,fw),line(d+.11,.05,fw)),step(.5,vRoad.z));float edge=line(abs(d)-4.18,.065,fw);
     float paint=max(edge,centre)*(.58+.42*wear)*(1.-crack*.5);vec3 pc=mix(vec3(.62,.62,.58),vec3(.66,.42,.07),step(abs(d),1.));col=mix(col,pc*(.82+.18*n2.r),paint);
     float grit=smoothstep(4.25,4.75,abs(d)+(n2.r-.5)*.55);Mat g=take(p/4.,3.,dx/4.,dy/4.);col=mix(col,g.a*.8,grit*.75);
     float rough=mix(.82,.62,track*.6)+.1*(a.r-.5);rough=mix(rough,.5,paint);float hollow=smoothstep(.45,.68,n1.r*.55+n3.g*.45+track*.10);float pud=uWet*hollow;
     col*=1.-uWet*.42;rough=mix(rough,.30,uWet);rough=mix(rough,.035,pud);
     diffuseColor.rgb=col;gR=rough;vec3 t=vec3(a.n.x,0.,a.n.y)*.55*(1.-pud)*(1.-paint*.5)*smoothstep(90.,15.,dist);
     // Rings of rain. Their slopes are taken outside the block (see post.js): far off, where a ring is smaller than a pixel, they calm it down.
     vec2 e0=floor(vWp.xz*5.2)/512.,e1=floor(vWp.xz*5.2*1.31+5.)/512.,e0x=dFdx(e0),e0y=dFdy(e0),e1x=dFdx(e1),e1y=dFdy(e1);
     if(uRain>.02&&dist<46.){vec2 rp=vWp.xz*5.2;vec3 rg=vec3(0.);for(int k=0;k<2;k++){vec2 c=floor(rp)+float(k)*17.;vec4 h=textureGrad(uNoise,(c+.5)/512.,k==0?e0x:e1x,k==0?e0y:e1y);vec2 o=fract(rp)-.5-(h.rg-.5)*.5;float ph=fract(uTime*1.5+h.a*7.+h.b*3.);float r=length(o);float ring=sin((r-ph*.42)*38.)*smoothstep(.13,.0,abs(r-ph*.42))*(1.-ph)*step(h.a,.35+.6*uRain);rg.xz+=o/max(r,.02)*ring;rp=rp*1.31+5.;}t+=rg*.15*uRain*smoothstep(46.,8.,dist)*(.35+.65*pud);}
     gN=normalize(normalize(vWn)+t);gMirror=clamp(uWet*(.16+.84*pud)*(1.-grit),0.,1.);`,
    fEnd: 'gl_FragColor.a=1.+gMirror;', fNormal: 'normal=normalize((viewMatrix*vec4(gN,0.)).xyz);', fRough: 'roughnessFactor=gR;', fLight: APPLY_LIGHTS,
  });

  // --- Sea --------------------------------------------------------------------
  const sea = patch(new THREE.MeshStandardMaterial({ roughness: 0.1, metalness: 0, color: 0xffffff, transparent: true }), 'zd-sea', {
    vPars: `${V_WORLD} attribute float aDepth; varying float vDepth; uniform float uTime,uGust; uniform sampler2D uNoise;`,
    vMain: 'vec2 sp=(modelMatrix*vec4(position,1.)).xz;float am=smoothstep(.2,7.,aDepth)*smoothstep(1500.,250.,distance(cameraPosition.xz,sp));transformed.y+=am*(.45+.62*uGust)*(sin(sp.x*.078+uTime*.75)*.30+sin(sp.x*.034+sp.y*.047+uTime*.58)*.34+sin(sp.y*.11-sp.x*.05+uTime*1.1)*.13);',
    vPost: `${V_WORLD_POST} vDepth=aDepth;`,
    fPars: `${HEADLIGHTS} varying float vDepth; vec3 gN; float gFoam; vec2 wv(vec2 p,float k){vec2 e=vec2(1./512.,0.);float a=texture2D(uNoise,p).r;return vec2(texture2D(uNoise,p+e.xy).r-a,texture2D(uNoise,p+e.yx).r-a)*k;}`,
    fMap: /* glsl */`
     vec2 p=vWp.xz;float dist=distance(cameraPosition,vWp);float t=uTime;
     vec2 g=wv(p/64.+vec2(t*.010,t*.004),5.5)+wv(p/23.27+vec2(-t*.017,t*.012),3.2)*smoothstep(900.,80.,dist);if(dist<260.)g+=wv(p/6.4+vec2(t*.05,-t*.035),1.5)*smoothstep(260.,30.,dist);
     float gust=texture2D(uNoise,p/1024.+uWind*t*.0008).r;g*=(.55+.9*gust)*(.62+.42*uGust)*mix(1.,.30,smoothstep(150.,2500.,dist));gN=normalize(vec3(-g.x,1.,-g.y));
     float dp=max(vDepth,0.);
     float set=sin(dp*1.55-t*.62+texture2D(uNoise,p/64.).r*7.)*.5+.5;float brk=smoothstep(.62,.98,set)*smoothstep(5.2,.9,dp);float lap=smoothstep(.85+.35*sin(t*.55),.05,dp);
     float lace=texture2D(uNoise,p/12.8+vec2(t*.012,0.)).b*.55+texture2D(uNoise,p/4.1-vec2(0.,t*.02)).b*.45;float caps=smoothstep(.80-.115*max(uGust-1.,0.),.93-.075*max(uGust-1.,0.),texture2D(uNoise,p/85.+uWind*t*.004).r*.6+gust*.5)*smoothstep(.55,.8,lace)*.5*smoothstep(1800.,200.,dist);
     gFoam=clamp((brk+lap)*smoothstep(.34,.70,lace+brk*.25+lap*.22)+caps,0.,1.);
     vec3 deep=vec3(.0035,.020,.030),shal=vec3(.020,.115,.105);vec3 body=mix(shal,deep,1.-exp(-dp*.30));
     diffuseColor.rgb=mix(body,vec3(.72,.76,.78),gFoam);diffuseColor.a=mix(1.-exp(-dp*1.3),1.,max(gFoam,smoothstep(30.,400.,dist)));diffuseColor.a*=smoothstep(-.05,.10,vDepth);`,
    fNormal: 'normal=normalize((viewMatrix*vec4(gN,0.)).xyz);', fRough: 'roughnessFactor=mix(mix(.10,.26,smoothstep(60.,2500.,distance(cameraPosition,vWp))),.8,gFoam);',
    fLight: `{vec3 vd=normalize(cameraPosition-vWp);float back=pow(max(dot(-vd,uKeyDir),0.),3.)*max(0.,1.-abs(vd.y)*2.);reflectedLight.directDiffuse+=uKeyColor*vec3(.006,.045,.036)*back*(1.-gFoam);}`,
  });

  const metal = patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.75, side: THREE.DoubleSide }), 'zd-metal', {
    vPars: V_WORLD, vPost: V_WORLD_POST, fPars: HEADLIGHTS,
    fMap: 'float grime=texture2D(uNoise,vec2(vWp.x+vWp.z,vWp.y*3.)/8.).r;diffuseColor.rgb*=.62+.55*grime;', fRough: 'roughnessFactor=mix(.62,.34,grime);', fLight: APPLY_LIGHTS,
  });

  // Painted props. Vertex colours above 1 mark retroreflective faces.
  const props = patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }), 'zd-props', {
    vPars: V_WORLD, vPost: V_WORLD_POST, fPars: `${HEADLIGHTS} vec3 gGlow;`,
    replace: [['#include <color_fragment>', `vec3 vc=vColor.rgb;float rf=step(1.01,max(vc.r,max(vc.g,vc.b)));vc=mix(vc,vc/8.,rf);diffuseColor.rgb*=vc;
      {vec3 r=normalize(cross(vec3(0.,1.,0.),uCarDir));vec3 q=vWp-(uCarPos+uCarDir*2.);float z=dot(q,uCarDir),l=length(q);vec3 toEye=normalize(cameraPosition-vWp);float cone=smoothstep(.72,.97,z/max(l,.01));gGlow=vc*rf*uHead*cone*.85/(1.+l*l*.00028)*smoothstep(-.2,.4,dot(toEye,-uCarDir));}`]],
    fEmissive: 'totalEmissiveRadiance+=gGlow;', fLight: APPLY_LIGHTS,
  });

  const rock = patch(new THREE.MeshStandardMaterial({ roughness: 0.95 }), 'zd-rock', {
    uniforms, dull: true, vPars: `${V_WORLD} varying vec3 vWn;`, vPost: `${V_WORLD_POST} vWn=normalize(mat3(modelMatrix)*mat3(instanceMatrix)*normal);`, fPars: `${HEADLIGHTS}${LAYERED} varying vec3 vWn; vec3 gN;`,
    fMap: `vec3 wn=normalize(vWn);vec3 b=pow(abs(wn),vec3(4.));b/=b.x+b.y+b.z;vec3 c=vec3(0.),nn=vec3(0.);
     if(b.x>.05){vec2 q=vWp.zy/3.2;c+=texture(tA,vec3(q,2.)).rgb*b.x;vec3 t=nz(texture(tN,vec3(q,2.)).xy);nn+=vec3(0.,t.y,t.x)*b.x;}if(b.y>.05){vec2 q=vWp.xz/3.2;c+=texture(tA,vec3(q,2.)).rgb*b.y;vec3 t=nz(texture(tN,vec3(q,2.)).xy);nn+=vec3(t.x,0.,t.y)*b.y;}if(b.z>.05){vec2 q=vWp.xy/3.2;c+=texture(tA,vec3(q,2.)).rgb*b.z;vec3 t=nz(texture(tN,vec3(q,2.)).xy);nn+=vec3(t.x,t.y,0.)*b.z;}
     float moss=smoothstep(.55,.9,wn.y+texture2D(uNoise,vWp.xz/12.).r*.5-.25);c=mix(c,c*vec3(.60,.72,.38),moss*.7);float w=smoothstep(2.2,.5,vWp.y);c*=mix(.95,.42,max(w,uWet*.6));diffuseColor.rgb=c;gN=normalize(wn+nn*.9);`,
    fNormal: 'normal=normalize((viewMatrix*vec4(gN,0.)).xyz);', fRough: 'roughnessFactor=mix(.95,.25,w);', fLight: APPLY_LIGHTS,
  });
  void U;
  return { land, road, sea, metal, props, rock, dispose() { [land, road, sea, metal, props, rock].forEach(m => m.dispose()); } };
}
