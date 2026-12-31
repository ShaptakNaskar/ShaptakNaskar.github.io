// HDR image pipeline: ambient occlusion, distance haze, motion blur, bloom,
// filmic tone mapping, then antialiased sharpening to the screen.
import * as THREE from 'three';
import { U, LITE, SAFE_STEP, COMMON, SKY_LOOKUP, fullscreen, pass } from './shared.js';

const HEAD = 'precision highp float; in vec2 vUv; out vec4 o;\n' + SAFE_STEP;
const DEPTH = `uniform sampler2D tDepth; uniform mat4 uInvProj,uInvView; uniform vec2 uNF;
float lin(float d){return uNF.x*uNF.y/(uNF.y-d*(uNF.y-uNF.x));}
vec3 viewPos(vec2 uv){float d=textureLod(tDepth,uv,0.).r;vec4 p=uInvProj*vec4(vec3(uv,d)*2.-1.,1.);return p.xyz/p.w;}`;

const AO = `${HEAD}${DEPTH} uniform vec2 uPx; uniform float uProj,uFrame,uNear;
void main(){vec2 c0=(floor(gl_FragCoord.xy)*2.+.5)*uPx; // pixel centres: at half size vUv falls between texels and one row reads the wrong depth
 float dz=textureLod(tDepth,c0,0.).r;if(dz>=.99999){o=vec4(1.);return;}vec3 p=viewPos(c0);if(-p.z>220.||-p.z<uNear){o=vec4(1.);return;} // uNear: a cabin around the camera shades itself; at arm's length this turns everything black
 vec3 dx=viewPos(c0+vec2(uPx.x,0.))-p,dx2=p-viewPos(c0-vec2(uPx.x,0.)),dy=viewPos(c0+vec2(0.,uPx.y))-p,dy2=p-viewPos(c0-vec2(0.,uPx.y));
 vec3 n=normalize(cross(abs(dx.z)<abs(dx2.z)?dx:dx2,abs(dy.z)<abs(dy2.z)?dy:dy2));
 float r=mix(.55,2.2,smoothstep(6.,60.,-p.z)),rs=clamp(r*uProj/-p.z,.004,.10);float ign=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
 float occ=0.;for(int i=0;i<10;i++){float a=(float(i)+ign)*2.39996,q=sqrt((float(i)+.5+ign*.4)/10.);vec2 s=c0+vec2(cos(a),sin(a)*uPx.y/uPx.x)*q*rs;vec3 v=viewPos(s)-p;float l=dot(v,v);occ+=max(0.,dot(v,n)-.012*-p.z*.12-.012)/(l+.04)*smoothstep(r*r*2.2,0.,l);}
 o=vec4(clamp(1.-occ*r*.34,0.,1.));}`;

// Direct3D cannot leave out a texture read inside an `if` or a loop when it must work out the mip level itself, so it does
// the whole block for every pixel, even with the effect off. So in such places the level is given. These images have only
// the one, and the noise is always seen enlarged here, so the picture is the same. On Lite the unused blocks are cut as well.
const NOISE = '\n#define NOISE(p) textureLod(uNoise,p,0.)\n';
const COMP = `${HEAD}${COMMON}${SKY_LOOKUP}${DEPTH} uniform sampler2D tColor,tAO; uniform vec2 uPx; uniform vec3 uCam; uniform float uAO,uFog,uMist,uFloor; uniform vec4 uGlow; uniform vec3 uBeamPos,uBeamDir; uniform float uBeam,uSSR; uniform mat4 uVP;
${NOISE}void main(){vec4 c=texture(tColor,vUv);float d=textureLod(tDepth,vUv,0.).r;
 vec4 vp=uInvProj*vec4(vec3(vUv,d)*2.-1.,1.);vec3 v=vp.xyz/vp.w;vec3 dir=normalize((uInvView*vec4(v,0.)).xyz);float dist=length(v);
 bool sky=d>=.999999;if(!sky){
#ifndef LITE
  if(uAO>.5){float z=lin(d),s=0.,w=0.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 q=vUv+vec2(x,y)*uPx*2.;float zz=lin(textureLod(tDepth,q,0.).r),k=1./(1.+abs(zz-z)*8./max(z*.08,.3));s+=textureLod(tAO,q,0.).r*k;w+=k;}float ao=s/w;ao=mix(ao,1.,smoothstep(120.,210.,dist));float lum=dot(c.rgb,vec3(.3,.6,.1));c.rgb*=mix(mix(vec3(ao*ao*.65+ao*.35),vec3(ao),.4),vec3(1.),smoothstep(1.2,6.,lum)*.6);}
  // Wet tarmac (alpha above 1) mirrors what is on screen: cars, trees, lamps.
  vec2 at=(uCam.xz+dir.xz*dist)/7.,wx=dFdx(at),wy=dFdy(at);
  float mir=c.a-1.;if(mir>.02&&uSSR>.5&&dist<90.){vec3 wp=uCam+dir*dist;float ign=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));vec2 rn=textureGrad(uNoise,wp.xz/7.+uTime*.013*uRain,wx,wy).rg-.5;vec3 n=normalize(vec3(rn.x*.05,1.,rn.y*.05)+vec3(dir.x,0.,dir.z)*(ign-.5)*mix(.13,.03,mir));vec3 R=reflect(dir,n);
   float t=.30+ign*.25,hitA=0.;vec2 hu=vec2(0.);for(int i=0;i<20;i++){vec4 q=uVP*vec4(wp+R*t,1.);vec2 u=q.xy/q.w*.5+.5;if(u.x<0.||u.x>1.||u.y<0.||u.y>1.||q.w<0.)break;float dd=textureLod(tDepth,u,0.).r;float sz=lin(dd);if(q.w>sz+.03){if(q.w-sz<.5+t*.35&&dd<.99999){hu=u;hitA=1.;}break;}t*=1.30;}
   if(hitA>0.){vec2 ed=smoothstep(vec2(0.),vec2(.07),hu)*smoothstep(vec2(1.),vec2(.93),hu);vec3 hc=min(textureLod(tColor,hu,0.).rgb,vec3(30.));float fr=.05+.95*pow(1.-max(dot(-dir,n),0.),3.);c.rgb=mix(c.rgb,hc,clamp(fr*(.35+.65*mir)*ed.x*ed.y*smoothstep(90.,45.,dist),0.,.92));}}
#endif
 }
 // Haze: thinner with height, tinted by the sky behind it. In mist it lies low, measured from the road, drifts in banks,
 // and covers the sky as well: whatever has no distance is simply very far away, so the horizon has no edge.
 if(!sky||uMist>.001){
  float D=sky?7000.:dist,H=mix(95.,40.,uMist),y0=uCam.y-uFloor*uMist,y1=max(y0+dir.y*D,-70.);float dn=.00019*uFog;float k=abs(y1-y0)<.5?exp(-y0/H):H*(exp(-y0/H)-exp(-y1/H))/(y1-y0);
  if(uMist>.001){vec2 dr=uWind*uTime*2.2;vec2 p1=uCam.xz+dir.xz*min(D*.6,46.),p2=uCam.xz+dir.xz*min(D*.8,210.);float bank=NOISE((p1-dr)/256.).r*.45+NOISE((p2-dr*1.4)/512.).r*.55;dn*=max(.12,1.+uMist*(bank-.47)*4.2*1.);}
  float od=D*(dn*k+(sky?0.:.000034*uHaze*min(1.,uFog)))*(sky?uMist:1.);vec3 T=exp(-od*mix(vec3(.80,1.,1.34),vec3(1.),uMist*.8));
  vec3 h=skyLookup(normalize(vec3(dir.x,max(dir.y,.0)+mix(.018,.06,uMist),dir.z)));float mu=max(dot(dir,uSunDir),0.);
#ifdef LITE
  float m2=mu*mu,m4=m2*m2,m8=m4*m4,m16=m8*m8,m32=m16*m16;vec3 glow=uSunColor*(m8*mu*.045+m32*m16*m8*m4*.10)*(1.+uMist*1.4);
#else
  vec3 glow=uSunColor*(pow(mu,9.)*.045+pow(mu,60.)*.10)*(1.+uMist*1.4);
#endif
  float dim=mix(1.,.36,uNight*uMist);if(sky)c.rgb*=mix(1.,.55,uNight*uMist);c.rgb=c.rgb*T+(h*.92*dim+glow)*(1.-T);
  // Taken from where the ray passes the lamps, closer together there, so that few samples do not show as grain.
  if(uMist>.02&&uHead>.2){vec3 o0=uCarPos+uCarDir*2.2+vec3(0.,.65,0.);float t0=max(0.,dot(o0-uCam,uCarDir)/max(dot(dir,uCarDir),.05)+.2),L=min(D,t0+46.)-t0;if(L>0.){float s=0.,j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));for(int i=0;i<8;i++){float u=(float(i)+j)/8.;vec3 q=uCam+dir*(t0+L*u*u)-o0;float r2=dot(q,q),z=dot(q,uCarDir);if(z>.1)s+=2.*u*smoothstep(.76,.995,z/sqrt(r2))*smoothstep(-1.4,.2,2.4-abs(q.y))/(2.5+r2*.05);}c.rgb+=vec3(1.,.93,.80)*uHead*s*L*uMist*.00012;}}
 }
 // The carnival's light hanging in the air, wherever the eye looks past it: one formula for sky, sea and land, so no edge.
 if(uGlow.w>0.){float D=sky?7000.:dist;vec3 g=uGlow.xyz-uCam;float b=dot(g,dir),q=length(g-dir*b)+20.;c.rgb+=vec3(1.,.50,.20)*uGlow.w*max(atan((D-b)/q)+atan(b/q),0.)*(1./(1.+q*q*.0011*mix(1.,.30,uMist)))*exp(-length(g)*.00019*uFog*.10)*mix(.6,1.15,uMist);}
 // The lighthouse beam, integrated analytically through sea haze.
 if(uBeam>0.){vec3 w0=uCam-uBeamPos;float b=dot(dir,uBeamDir),dd=dot(w0,dir),e=dot(w0,uBeamDir),den=1.-b*b;float s=clamp((b*e-dd)/max(den,1e-4),0.,min(dist,4000.)),t=clamp(dot(uCam+dir*s-uBeamPos,uBeamDir),0.,2600.);float q=length(uCam+dir*s-uBeamPos-uBeamDir*t),r=1.1+t*.028;float g=exp(-q*q/(r*r))*r/sqrt(max(den,.02))/(1.+t*.05)/(1.+t*.0016*t*.02);c.rgb+=vec3(1.,.86,.62)*g*uBeam;}
 o=c;}`;

const BLUR = `${HEAD}${DEPTH} uniform sampler2D tColor; uniform mat4 uPrev; uniform float uAmount;
void main(){vec4 c=texture(tColor,vUv);float d=textureLod(tDepth,vUv,0.).r;vec4 v=uInvProj*vec4(vec3(vUv,d)*2.-1.,1.);vec4 w=uInvView*vec4(v.xyz/v.w,1.);vec4 p=uPrev*w;
 vec2 vel=(vUv-(p.xy/p.w*.5+.5))*uAmount*clamp(c.a,0.,1.);float l=length(vel);vel*=min(1.,.055/max(l,1e-5));if(l<.0012){o=c;return;}
 float n=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));vec3 s=c.rgb;float k=1.;for(int i=0;i<9;i++){float t=(float(i)+n)/9.-.5;vec4 q=textureLod(tColor,vUv+vel*t,0.);float qa=clamp(q.a,0.,1.);s+=q.rgb*qa;k+=qa;}o=vec4(s/k,c.a);}`;

const DOWN = `${HEAD} uniform sampler2D tColor; uniform vec2 uPx; uniform float uFirst;
vec3 s(float x,float y){vec3 c=texture(tColor,vUv+vec2(x,y)*uPx).rgb;return uFirst>.5?min(c,vec3(60.)):c;}
#ifdef LITE
// Four samples between the pixels see the same sixteen pixels.
void main(){vec3 j=s(-1.,1.),k=s(1.,1.),l=s(-1.,-1.),m=s(1.,-1.),q=(j+k+l+m)*.25;o=vec4(uFirst>.5?q/(1.+max(q.r,max(q.g,q.b))*.12):q,1.);}
#else
void main(){vec3 a=s(-2.,2.),b=s(0.,2.),c=s(2.,2.),d=s(-2.,0.),e=s(0.,0.),f=s(2.,0.),g=s(-2.,-2.),h=s(0.,-2.),i=s(2.,-2.),j=s(-1.,1.),k=s(1.,1.),l=s(-1.,-1.),m=s(1.,-1.);
 if(uFirst>.5){vec3 q0=(j+k+l+m)*.25;float w=1./(1.+max(q0.r,max(q0.g,q0.b))*.12);o=vec4((e*.125+(a+c+g+i)*.03125+(b+d+f+h)*.0625+(j+k+l+m)*.125)*w,1.);}
 else o=vec4(e*.125+(a+c+g+i)*.03125+(b+d+f+h)*.0625+(j+k+l+m)*.125,1.);}
#endif`;
const UP = `${HEAD} uniform sampler2D tColor; uniform vec2 uPx; uniform float uGain;
vec3 s(float x,float y){return texture(tColor,vUv+vec2(x,y)*uPx).rgb;}
#ifdef LITE
void main(){o=vec4((s(-.5,-.5)+s(.5,-.5)+s(-.5,.5)+s(.5,.5))*.25*uGain,1.);} // the same nine weights: the chip mixes four pixels at a time
#else
void main(){o=vec4((s(0.,0.)*4.+(s(-1.,0.)+s(1.,0.)+s(0.,1.)+s(0.,-1.))*2.+s(-1.,1.)+s(1.,1.)+s(-1.,-1.)+s(1.,-1.))/16.*uGain,1.);}
#endif`;

const FINAL = `${HEAD} uniform sampler2D tColor,tBloom; uniform float uExposure,uBloom,uTime,uVignette,uNight,uWarm,uFade,uDrops,uSlide,uAspect,uInside; uniform vec2 uPx; uniform sampler2D uNoise;
const mat3 IN=mat3(.842479062253094,.0423282422610123,.0423756549057051,.0784335999999992,.878468636469772,.0784336,.0792237451477643,.0791661274605434,.879142973793104);
const mat3 OUT=mat3(1.19687900512017,-.0528968517574562,-.0529716355144438,-.0980208811401368,1.15190312990417,-.0980434501171241,-.0990297440797205,-.0989611768448433,1.15107367264116);
vec3 curve(vec3 x){vec3 a=x*x,b=a*a;return 15.5*b*a-40.14*b*x+31.96*b-6.868*a*x+.4298*a+.1191*x-.00232;}
vec3 agx(vec3 v){v=IN*max(v,0.);v=clamp(log2(max(v,1e-10)),-12.47393,4.026069);return curve((v+12.47393)/16.5);}
${NOISE}// Raindrops on the glass bend the picture; at speed they are pushed up and away.
vec3 drops(vec2 uv,float n,float rate,float slide){vec2 g=vec2(uv.x*uAspect,uv.y)*n;g.y-=uTime*slide*(.4+.6*NOISE(vec2(floor(g.x)*.137,.3)).a);vec2 id=floor(g);vec4 h=NOISE((id+.5)*.0371);vec2 f=fract(g)-.5-(h.rg-.5)*.55;f.y*=mix(1.,.62,clamp(abs(slide),0.,1.));float life=fract(uTime*rate+h.a*9.);float r=(.10+.20*h.b)*smoothstep(0.,.06,life)*(1.-life*.75);float d=length(f);float m=smoothstep(r,r*.55,d)*step(h.a,uDrops*.8);return vec3(f/max(r,.02)*m,m);}
void main(){vec2 uv=vUv;float glint=0.;float pane=uInside>.5?smoothstep(.45,.75,texture(tColor,vUv).a):1.;if(uDrops>.01&&pane>0.){vec3 a=drops(vUv,7.,.31,uSlide),q=drops(vUv+3.7,15.,.47,uSlide*1.5);vec2 o=a.xy*.030+q.xy*.014;vec2 at=clamp(vUv-o*pane,.001,.999);if(uInside<.5||textureLod(tColor,at,0.).a>.5){uv=at;glint=(a.z*max(a.y,0.)+q.z*max(q.y,0.))*.10*pane;}}
 vec3 c=texture(tColor,uv).rgb*(1.+glint);vec3 b=texture(tBloom,vUv).rgb;c=mix(c,b,uBloom);
 c*=uExposure;vec2 q=vUv-.5;c*=mix(1.,smoothstep(.95,.22,length(q*vec2(1.,.82))),uVignette);
 vec3 a=agx(c);
 // Look: a print-film shape. Cool shadows, warm highlights, more punch than stock AgX.
 float l=dot(a,vec3(.2126,.7152,.0722));vec3 off=mix(vec3(-.006,.0,.012),vec3(-.004,.002,.016),uNight);a=pow(max(a+off*(1.-l),0.),mix(vec3(1.28),vec3(1.20),uNight));l=dot(a,vec3(.2126,.7152,.0722));
 a=l+(a-l)*mix(1.34,1.12,uNight);a*=mix(vec3(1.),vec3(1.035,1.,.955),smoothstep(.35,.95,l)*uWarm);

#ifdef LITE
 // The same curve with one power instead of two: x^2.2 and then ^(1/2.4). The dark end is fitted to within a fifth of a step in 255.
 a=clamp(OUT*a,0.,1.);a=mix(a*a*(.42+2.4*a)*12.92,1.055*pow(max(a,1e-3),vec3(.9166667))-.055,step(.0727,a));
#else
 a=pow(clamp(OUT*a,0.,1.),vec3(2.2));a=mix(a*12.92,1.055*pow(max(a,1e-5),vec3(1./2.4))-.055,step(.0031308,a));
#endif
 // Film grain. It must be random: a patterned noise turns into a visible cross-hatch once the picture is enlarged.
 vec3 gp=fract(vec3(gl_FragCoord.xyx)*.1031+fract(uTime*7.)*.37);gp+=dot(gp,gp.yzx+33.33);float g=fract((gp.x+gp.y)*gp.z)-.5;a+=g*(.014+.012*uNight)*(1.-l*.6);a*=uFade;
 o=vec4(a,dot(a,vec3(.299,.587,.114)));float mark=textureLod(tColor,vUv,0.).a;if((uInside>.5&&mark<-.5)||abs(mark-1.01)<.003)o.a=.5; // the instruments and the boards beside the road: one even value, so the edge smoothing passes over the lettering and only sharpens it
}`;

// FXAA (quality 12-ish) followed by contrast-adaptive sharpening; also upscales.
const SCREEN = `${HEAD} uniform sampler2D tColor; uniform vec2 uPx; uniform float uSharp;
void main(){vec4 m=texture(tColor,vUv);float n=textureOffset(tColor,vUv,ivec2(0,1)).a,s=textureOffset(tColor,vUv,ivec2(0,-1)).a,e=textureOffset(tColor,vUv,ivec2(1,0)).a,w=textureOffset(tColor,vUv,ivec2(-1,0)).a;
 float hi=max(m.a,max(max(n,s),max(e,w))),lo=min(m.a,min(min(n,s),min(e,w))),r=hi-lo;vec3 c=m.rgb;
 if(r>max(.045,hi*.11)){float nw=textureOffset(tColor,vUv,ivec2(-1,1)).a,ne=textureOffset(tColor,vUv,ivec2(1,1)).a,sw=textureOffset(tColor,vUv,ivec2(-1,-1)).a,se=textureOffset(tColor,vUv,ivec2(1,-1)).a;
  vec2 dir=vec2(-((nw+ne)-(sw+se)),((nw+sw)-(ne+se)));float red=max((nw+ne+sw+se)*.03125,.0078125),rc=1./(min(abs(dir.x),abs(dir.y))+red);dir=clamp(dir*rc,-8.,8.)*uPx;
  vec3 a=.5*(texture(tColor,vUv+dir*(-1./6.)).rgb+texture(tColor,vUv+dir/6.).rgb);vec3 b=a*.5+.25*(texture(tColor,vUv-dir*.5).rgb+texture(tColor,vUv+dir*.5).rgb);float lb=dot(b,vec3(.299,.587,.114));c=(lb<lo||lb>hi)?a:b;}
 else{vec3 N=textureOffset(tColor,vUv,ivec2(0,1)).rgb,S=textureOffset(tColor,vUv,ivec2(0,-1)).rgb,E=textureOffset(tColor,vUv,ivec2(1,0)).rgb,W=textureOffset(tColor,vUv,ivec2(-1,0)).rgb;float k=-uSharp*sqrt(clamp(min(lo,1.-hi)/max(hi,1e-3),0.,1.))*.2;c=clamp((c+(N+S+E+W)*k)/(1.+4.*k),0.,1.);}
 o=vec4(c,1.);}`;

const MIPS = 6;
export function createPost(renderer) {
  const HF = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false };
  const SMALL = { ...HF, format: THREE.RGBFormat, type: THREE.UnsignedInt101111Type }; // the glow has no transparency: half the memory to move
  let scene, half, comp, blur, ldr; const down = [], up = [];
  const v2 = () => ({ value: new THREE.Vector2() }), tex = () => ({ value: null });
  const depth = { tDepth: tex(), uInvProj: { value: new THREE.Matrix4() }, uInvView: { value: new THREE.Matrix4() }, uNF: v2() };
  const ao = pass(AO, { ...depth, uPx: v2(), uProj: { value: 1 }, uFrame: { value: 0 }, uNear: { value: 0 } });
  const compP = pass(COMP, { ...U, ...depth, tColor: tex(), tAO: tex(), uPx: v2(), uCam: { value: new THREE.Vector3() }, uAO: { value: 1 }, uFog: { value: 1 }, uMist: { value: 0 }, uFloor: { value: 0 }, uGlow: { value: new THREE.Vector4() }, uBeamPos: { value: new THREE.Vector3() }, uBeamDir: { value: new THREE.Vector3(1, 0, 0) }, uBeam: { value: 0 }, uSSR: { value: 1 }, uVP: { value: new THREE.Matrix4() } });
  const blurP = pass(BLUR, { ...depth, tColor: tex(), uPrev: { value: new THREE.Matrix4() }, uAmount: { value: 0.5 } });
  const downP = pass(DOWN, { tColor: tex(), uPx: v2(), uFirst: { value: 0 } });
  const upP = pass(UP, { tColor: tex(), uPx: v2(), uGain: { value: 1 } }, { blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, transparent: true });
  const finalP = pass(FINAL, { tColor: tex(), tBloom: tex(), uExposure: { value: 1 }, uBloom: { value: 0.05 }, uTime: U.uTime, uVignette: { value: 0.5 }, uNight: U.uNight, uWarm: { value: 1 }, uFade: { value: 1 }, uPx: v2(), uDrops: { value: 0 }, uSlide: { value: 0 }, uAspect: { value: 1.6 }, uInside: { value: 0 }, uNoise: U.uNoise });
  const screenP = pass(SCREEN, { tColor: tex(), uPx: v2(), uSharp: { value: 0.7 } });
  const state = { ao: true, motionBlur: 0.5, exposure: 1, bloom: 0.055, vignette: 0.45, fade: 1, samples: 4, mips: MIPS, mirror: true, drops: 0, slide: 0, inside: false, near: 0, fog: 1, floor: 0, uniforms: compP.uniforms };
  const disposeAll = () => { for (const t of [scene, half, comp, blur, ldr, ...down, ...up]) { t?.depthTexture?.dispose(); t?.dispose(); } down.length = up.length = 0; };
  function setSize(w, h) {
    for (const m of [compP, finalP, downP, upP]) if (('LITE' in m.defines) !== LITE.on) { if (LITE.on) m.defines.LITE = ''; else delete m.defines.LITE; m.needsUpdate = true; }
    disposeAll(); w = Math.max(16, Math.round(w)); h = Math.max(16, Math.round(h));
    scene = new THREE.WebGLRenderTarget(w, h, { ...HF, depthBuffer: true, samples: state.samples });
    scene.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
    half = new THREE.WebGLRenderTarget(w >> 1, h >> 1, { format: THREE.RedFormat, type: THREE.UnsignedByteType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    comp = new THREE.WebGLRenderTarget(w, h, HF); blur = new THREE.WebGLRenderTarget(w, h, HF);
    ldr = new THREE.WebGLRenderTarget(w, h, { type: THREE.UnsignedByteType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    let a = w >> 1, b = h >> 1; for (let i = 0; i < state.mips; i++) { down.push(new THREE.WebGLRenderTarget(Math.max(1, a), Math.max(1, b), LITE.on ? SMALL : HF)); a >>= 1; b >>= 1; }
    state.width = w; state.height = h;
  }
  const prev = new THREE.Matrix4(), vp = new THREE.Matrix4(); let primed = false;
  /** Call when the origin or camera jumps so nothing smears across the cut. */
  const cut = () => { primed = false; };
  function render(world, camera, dt) {
    const w = state.width, h = state.height;
    renderer.setRenderTarget(scene); renderer.clear(); renderer.render(world, camera);
    depth.tDepth.value = scene.depthTexture; depth.uInvProj.value.copy(camera.projectionMatrixInverse); depth.uInvView.value.copy(camera.matrixWorld); depth.uNF.value.set(camera.near, camera.far);
    if (state.ao) { ao.uniforms.uNear.value = state.near; ao.uniforms.uPx.value.set(1 / w, 1 / h); ao.uniforms.uProj.value = camera.projectionMatrix.elements[0] * 0.5; fullscreen(renderer, ao, half); }
    const c = compP.uniforms; c.tColor.value = scene.texture; c.tAO.value = half.texture; c.uAO.value = state.ao ? 1 : 0; c.uSSR.value = state.mirror && U.uWet.value > 0.05 ? 1 : 0; c.uFog.value = state.fog; c.uMist.value = THREE.MathUtils.smoothstep(state.fog, 9, 30); c.uFloor.value = state.floor; c.uVP.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); c.uPx.value.set(1 / w, 1 / h); c.uCam.value.setFromMatrixPosition(camera.matrixWorld);
    fullscreen(renderer, compP, comp); let src = comp;
    vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    if (state.motionBlur > 0 && primed) { const b = blurP.uniforms; b.tColor.value = comp.texture; b.uPrev.value.copy(prev); b.uAmount.value = state.motionBlur * Math.min(2, (1 / 60) / Math.max(dt, 1e-3)); fullscreen(renderer, blurP, blur); src = blur; }
    prev.copy(vp); primed = true;
    let from = src; for (let i = 0; i < down.length; i++) { downP.uniforms.tColor.value = from.texture; downP.uniforms.uPx.value.set(1 / from.width, 1 / from.height); downP.uniforms.uFirst.value = i ? 0 : 1; fullscreen(renderer, downP, down[i]); from = down[i]; }
    for (let i = down.length - 1; i > 0; i--) { upP.uniforms.tColor.value = down[i].texture; upP.uniforms.uPx.value.set(1 / down[i].width, 1 / down[i].height); upP.uniforms.uGain.value = 1; fullscreen(renderer, upP, down[i - 1]); }
    const f = finalP.uniforms; f.tColor.value = src.texture; f.tBloom.value = down[0].texture; f.uExposure.value = state.exposure; f.uBloom.value = state.bloom / 2; f.uVignette.value = state.vignette; f.uFade.value = state.fade; f.uDrops.value = state.drops; f.uSlide.value = state.slide; f.uInside.value = state.inside ? 1 : 0; f.uAspect.value = w / h; fullscreen(renderer, finalP, ldr);
    screenP.uniforms.tColor.value = ldr.texture; screenP.uniforms.uPx.value.set(1 / w, 1 / h); fullscreen(renderer, screenP, away);
  }
  // The canvas itself can be busy until the screen has taken the last picture from it, so whoever draws on it may wait for the
  // next refresh. A picture that is only being timed goes to an image of the same size instead, and `show` puts it on the canvas.
  let away = null;
  const aside = on => { const c = renderer.domElement; if (!on) { away = null; return; } if (stage && (stage.width !== c.width || stage.height !== c.height)) { stage.dispose(); stage = null; } away = stage ??= new THREE.WebGLRenderTarget(c.width, c.height, { type: THREE.UnsignedByteType, depthBuffer: false }); }, show = () => fullscreen(renderer, screenP, null); let stage = null;
  /** Wait until everything drawn so far is really finished. Reads an internal image: the screen's own would wait for the display too. */
  const finish = () => { const px = new Uint8Array(4); renderer.readRenderTargetPixels(ldr, 0, 0, 1, 1, px); return px[3]; };
  const passes = [ao, compP, blurP, downP, upP, finalP, screenP]; compP.userData.lite = finalP.userData.lite = downP.userData.lite = upP.userData.lite = true;
  const dispose = () => { disposeAll(); stage?.dispose(); passes.forEach(m => m.dispose()); };
  return Object.assign(state, { setSize, render, cut, finish, aside, show, passes, dispose });
}
