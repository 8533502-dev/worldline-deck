/* 场景库：每个场景是一段全屏片元着色器，背景实时渲染。
   tone：dark = 上面放白字，light = 上面放黑字，theme = 跟着整套 PPT 的深浅走。
   busy：画面有多花（0~1），越花，内容页自动垫的遮罩越重，保证字看得清。 */
window.DECK_SCENES = (() => {
const HEAD = `#version 300 es
precision highp float;
uniform vec2 uRes; uniform float uT, uB, uLight; uniform vec4 uP; uniform sampler2D uLogo; uniform float uHasLogo;
uniform vec3 uInk, uPaper, uSilver, uAcc;
out vec4 O;
float h21(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec2 h22(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xx+q.yz)*q.zy);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+1.),f.x),f.y);}
float fbm(vec2 p){float s=0.,a=.5;mat2 m=mat2(1.6,1.2,-1.2,1.6);for(int i=0;i<6;i++){s+=a*vn(p);p=m*p;a*=.5;}return s;}
float fbm3(vec2 p){float s=0.,a=.5;mat2 m=mat2(1.6,1.2,-1.2,1.6);for(int i=0;i<3;i++){s+=a*vn(p);p=m*p;a*=.5;}return s;}
float asp(){return uRes.x/uRes.y;}
`;
const TAIL = `
void main(){
  vec2 fc=gl_FragCoord.xy; vec2 uv=(fc-.5*uRes)/uRes.y;
  vec3 c=scene(uv,fc);
#ifdef HDR
  c=vec3(1.)-exp(-c*1.35);
#endif
  c=pow(max(c,0.),vec3(1./2.2));
  c+=(h21(fc+fract(uT*7.13)*97.)-.5)*.028;
  c*=1.-(1.-uLight*.7)*.12*dot(uv,uv);
  O=vec4(clamp(c,0.,1.),1.);
}`;

const S = {};

/* 墨流：深色烟雾，安静，适合大多数内容页 */
S.ink = { name:'墨流', tone:'dark', busy:.15, hdr:true, src:`
vec3 scene(vec2 uv, vec2 fc){
  float t=uT*.03+uB*.12;
  vec2 p=uv*1.7+vec2(.4,.1);
  vec2 q=vec2(fbm(p+vec2(0.,t)),fbm(p+vec2(5.2,1.3)+t*.7));
  vec2 r=vec2(fbm(p+2.6*q+vec2(1.7,9.2)+t*1.3),fbm(p+2.6*q+vec2(8.3,2.8)-t));
  float f=fbm(p+2.4*r);
  vec3 c=uInk*1.7+vec3(.007,.008,.011);
  c=mix(c,uSilver*.08,smoothstep(.35,.85,f));
  c=mix(c,uSilver*.22,smoothstep(.62,1.05,f*(.55+.8*r.x)));
  float hl=pow(smoothstep(.55,.98,f),4.)*smoothstep(.35,.95,length(q));
  c+=uSilver*hl*.55+uAcc*hl*.04;
  c*=.7+.55*smoothstep(-1.1,.7,uv.y*.7+uv.x*.55);
  return c;
}`};

/* 纸面：浅色纸张，最适合字多的页 */
S.paper = { name:'纸面', tone:'light', busy:.05, src:`
vec3 scene(vec2 uv, vec2 fc){
  vec3 c=uPaper;
  float l=fbm(uv*1.2+vec2(uT*.008,uT*.005));
  c*=.93+.07*l;
  float win=smoothstep(1.6,.1,length((uv-vec2(-.7,.55))*vec2(.75,1.1)));
  c*=.95+.06*win;
  float b=sin(uv.x*4.5-uv.y*2.6+fbm(uv*1.8+uT*.025)*3.)*.5+.5;
  c*=1.-.03*smoothstep(.55,.95,b);
  float fib=vn(fc*vec2(.3,3.2))*vn(fc*vec2(2.8,.35));
  c*=1.-.03*fib;
  vec2 rp=(uv-vec2(.66*asp()/1.7778,-.06))/.5;
  float ring=max(length(rp)-1.,-(length(rp-vec2(.09,.09))-.618));
  c*=1.-.03*smoothstep(.006,-.006,ring);
  return c;
}`};

/* 世界线：工作室标志的圆与线，封面、章节、结尾用 */
S.rings = { name:'世界线', tone:'theme', busy:.2, hdr:true, src:`
vec3 scene(vec2 uv, vec2 fc){
  float A=asp();
  vec2 C=vec2(.47*A/1.7778,-.02)+uP.xy;
  float Sz=.34*uP.z*(1.+.03*sin(uT*.25)+.04*uB);
  vec2 p=(uv-C)/Sz;
  float L=uLight;
  vec3 bgD=uInk*.85+vec3(.003)*(1.-length(uv));
  vec3 bgL=uPaper*(.92+.06*fbm(uv*1.4+uT*.01));
  vec3 bg=mix(bgD,bgL,L);
  float glow=exp(-max(length(p)-.4,0.)*2.2);
  bg+=mix(uSilver*.05,-uInk*.0,L)*glow;
  if(L>.5){ float sh=smoothstep(1.35,.85,length(p-vec2(-.05,-.12))); bg*=1.-.16*sh; }
  float px=1.5/(uRes.y*Sz);
  float dO=length(p)-1.;
  vec2 ic=vec2(.09,.09); float dI=length(p-ic)-.618;
  float ringM=smoothstep(px,-px,dO)*smoothstep(-px,px,dI);
  float holeM=smoothstep(px,-px,dI);
  float ly=-.236, lh=.037;
  float lineX=smoothstep(.0,2.4,uT);
  float head=mix(-uP.w,.236,1.-pow(1.-lineX,3.));
  vec2 lp=p-vec2(clamp(p.x,-99.,min(head,.236)),ly);
  float dl=length(lp)-lh;
  float lineM=smoothstep(px,-px,dl);
  float ang=uT*.12;
  vec3 Ld=normalize(vec3(cos(ang)*.7,.55+.2*sin(ang*.7),.6));
  float bev=.07;
  float hO=smoothstep(0.,bev,-dO), hI=smoothstep(0.,bev,dI);
  float h=min(hO,hI);
  vec2 e=vec2(.014,0.);
  float hx=min(smoothstep(0.,bev,-(length(p+e.xy)-1.)),smoothstep(0.,bev,length(p+e.xy-ic)-.618))-min(smoothstep(0.,bev,-(length(p-e.xy)-1.)),smoothstep(0.,bev,length(p-e.xy-ic)-.618));
  float hy=min(smoothstep(0.,bev,-(length(p+e.yx)-1.)),smoothstep(0.,bev,length(p+e.yx-ic)-.618))-min(smoothstep(0.,bev,-(length(p-e.yx)-1.)),smoothstep(0.,bev,length(p-e.yx-ic)-.618));
  vec3 n=normalize(vec3(-hx,-hy,.03));
  float dif=max(dot(n,Ld),0.);
  float spec=pow(max(dot(reflect(-Ld,n),vec3(0,0,1)),0.),24.)*smoothstep(.02,.2,h)*smoothstep(.02,.2,1.-h);
  float sheen=.5+.5*sin(p.x*2.2+p.y*1.4+uT*.2);
  vec3 ringD=uInk*1.6+uSilver*(.04+.10*sheen)+uSilver*(.55*spec+.12*dif*(1.-h));
  vec3 ringL=uInk*1.2+uSilver*(.03+.05*sheen)+uSilver*(.35*spec+.06*dif*(1.-h));
  vec3 ringC=mix(ringD,ringL,L);
  vec3 holeC=uPaper*(mix(1.05,.98,L)-.08*length(p-ic));
  vec3 c=bg;
  c=mix(c,ringC,ringM);
  c=mix(c,holeC,holeM);
  float inRing=ringM, inHole=holeM, outside=1.-max(ringM,holeM);
  vec3 lineOut=mix(uSilver*.9,uInk*1.3,L);
  float fadeL=smoothstep(-uP.w,-1.05,p.x);
  float pulse=exp(-pow((p.x-(fract(uT*.15)*(uP.w-.7)-uP.w))*3.,2.))*.9;
  c=mix(c,lineOut+uSilver*pulse*(1.-L),lineM*outside*fadeL*.9);
  c=mix(c,uPaper*1.02,lineM*inRing);
  c=mix(c,uInk,lineM*inHole);
  return c;
}`};

/* 海面：月光下的银色海面，开场、讲愿景 */
S.ocean = { name:'海面', tone:'dark', busy:.4, hdr:true, src:`
float wv(vec2 p, int oct){
  float h=0., a=.5, f=.16; vec2 d=vec2(1.,.22); float t=uT*.5;
  mat2 R=mat2(.8,.6,-.6,.8);
  for(int i=0;i<7;i++){ if(i>=oct) break;
    float x=dot(d,p)*f+t*(1.+float(i)*.4);
    float n=vn(p*f*.6+float(i)*3.1)*2.;
    float w=1.-abs(sin(x+n)); w=w*w*(3.-2.*w);
    h+=a*w; d=R*d; f*=1.9; a*=.4; }
  return h;
}
vec3 moonDir(){ return normalize(vec3(.22,.10,1.)); }
vec3 sky(vec3 rd){
  float y=max(rd.y,0.);
  vec3 zen=vec3(.010,.011,.013), hor=vec3(.092,.094,.100);
  vec3 c=mix(hor,zen,pow(y,.5));
  float s=max(dot(rd,moonDir()),0.);
  c+=uSilver*(pow(s,40.)*.25+pow(s,6.)*.05)+vec3(1.4,1.4,1.35)*smoothstep(.99965,.9998,s)*3.;
  vec2 cp=rd.xz/(rd.y+.1)*1.1+vec2(uT*.008,0.);
  float cl=smoothstep(.5,.9,fbm(cp*.5));
  c=mix(c,vec3(.035,.036,.04)+uSilver*.25*pow(s,8.),cl*smoothstep(.0,.2,rd.y)*.8);
  return c;
}
vec3 scene(vec2 uv, vec2 fc){
  vec3 ro=vec3(0.,2.+uB*.7,uT*1.);
  vec3 rd=normalize(vec3(uv.x,uv.y-.12,1.2));
  if(rd.y>-.002) return sky(rd);
  float t=0.;
  for(int i=0;i<60;i++){ vec3 p=ro+rd*t; float d=p.y-wv(p.xz,4); if(d<.01*t*.1+.005) break; t+=max(d*.8,.02*t); if(t>300.) break; }
  vec3 p=ro+rd*t;
  float e=.02+t*.002;
  float hc=wv(p.xz,7);
  vec3 n=normalize(vec3(hc-wv(p.xz+vec2(e,0.),7),e,hc-wv(p.xz+vec2(0.,e),7)));
  n=normalize(mix(n,vec3(0,1,0),smoothstep(40.,250.,t)*.85));
  vec3 rf=reflect(rd,n); rf.y=abs(rf.y);
  float fr=.02+.98*pow(1.-max(dot(n,-rd),0.),5.);
  vec3 c=vec3(.003,.0035,.004)+vec3(.010,.011,.012)*max(hc-.4,0.);
  c=mix(c,sky(rf),fr);
  float g=pow(max(dot(rf,moonDir()),0.),300.);
  c+=vec3(1.3,1.3,1.25)*g*4.;
  float fog=1.-exp(-t*.006);
  c=mix(c,vec3(.082,.084,.090),fog);
  return c;
}`};

/* 云海：在云层上方，明亮、开阔 */
S.clouds = { name:'云海', tone:'light', busy:.5, hdr:true, src:`
vec3 skyc(vec3 rd, vec3 sd){
  float y=max(rd.y,0.);
  vec3 c=mix(vec3(.84,.85,.87),vec3(.56,.58,.62),pow(y,.5));
  float s=max(dot(rd,sd),0.);
  c+=vec3(1.)*pow(s,8.)*.25+vec3(1.4)*pow(s,600.)*2.;
  vec2 cp=rd.xz/(rd.y+.05)+vec2(uT*.006,0.);
  float ci=smoothstep(.55,.95,fbm(cp*vec2(.35,1.4)));
  c=mix(c,vec3(.95,.97,1.),ci*.35*smoothstep(.0,.25,rd.y));
  return c;
}
vec3 scene(vec2 uv, vec2 fc){
  vec3 sd=normalize(vec3(-.4,.35,1.));
  vec3 ro=vec3(0.,0.,uT*.25+uB*1.2);
  vec3 rd=normalize(vec3(uv.x,uv.y-.02,1.3));
  vec3 c=skyc(rd,sd);
  if(rd.y<.0){
    float H=1.;
    float t=H/(-rd.y);
    vec3 P=ro+rd*t;
    vec2 q=P.xz*.42+vec2(uT*.012,0.);
    float d=fbm(q+.5*fbm(q*.7+3.));
    float d2=fbm(q+sd.xz*.08+.5*fbm(q*.7+3.+sd.xz*.05));
    float cov=smoothstep(.44,.66,d);
    float lit=clamp((d-d2)*14.+.6,0.,1.);
    vec3 cl=mix(vec3(.58,.59,.62),vec3(1.12,1.12,1.11),lit);
    cl=mix(cl,vec3(1.1,1.1,1.09),pow(cov,6.)*.5);
    vec3 below=vec3(.42,.43,.46);
    vec3 g=mix(below,cl,cov);
    float fog=1.-exp(-t*.028);
    vec3 hz=vec3(.88,.885,.89);
    g=mix(g,hz,fog);
    c=mix(hz,g,smoothstep(.0,-.012,rd.y));
  }
  return c;
}`};

/* 星河：深空星场，可以往前飞，讲未来和规模 */
S.stars = { name:'星河', tone:'dark', busy:.25, hdr:true, src:`
/* 每颗星的光晕从周围 3×3 个格子里收集，光晕不会被格子边界切断 */
vec3 starLayer(vec2 p, float fade){
  vec2 id=floor(p), f=fract(p);
  vec3 acc=vec3(0.);
  for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){
    vec2 g=vec2(x,y), cid=id+g;
    vec2 o=h22(cid)*.8+.1;
    vec2 d=g+o-f;
    float r=length(d);
    float m=h21(cid+7.1);
    float br=pow(m,8.)*2.2+.03*step(.55,m);
    float core=br*.0009/(r*r+.0009);
    float halo=br*.04*exp(-r*7.);
    float spike=step(.965,m)*(exp(-abs(d.x)*60.)*exp(-abs(d.y)*3.5)+exp(-abs(d.y)*60.)*exp(-abs(d.x)*3.5))*.35;
    float tw=.75+.25*sin(uT*1.7+m*40.);
    vec3 tint=mix(vec3(.86,.88,.92),vec3(1.,.98,.94),h21(cid+2.3));
    acc+=tint*(core+halo+spike)*tw;
  }
  return acc*fade;
}
vec3 scene(vec2 uv, vec2 fc){
  vec3 c=uInk*1.5+vec3(.006,.007,.009)*(1.3-length(uv));
  float n=fbm(uv*1.1+vec2(uT*.004,0.));
  float n2=fbm(uv*2.2+n*2.2+vec2(0.,uT*.003));
  c+=uSilver*.05*pow(n2,2.6)*2.5;
  float sp=uT*.018+uB*.18;
  for(int i=0;i<4;i++){
    float dep=fract(float(i)*.25+sp);
    float sc=mix(22.,3.,dep);
    float fade=smoothstep(0.,.3,dep)*smoothstep(1.,.8,dep);
    c+=starLayer(uv*sc+float(i)*17.3,fade)*.9;
  }
  return c;
}`};

/* 网格大地：透视网格往前推，科技、产品感 */
S.grid = { name:'网格', tone:'theme', busy:.3, hdr:true, src:`
vec3 scene(vec2 uv, vec2 fc){
  float L=uLight;
  float hz=-.06;
  vec3 skyD=mix(uInk*1.2,uInk*.5,smoothstep(hz,.6,uv.y));
  vec3 skyL=mix(uPaper*.96,uPaper,smoothstep(hz,.6,uv.y));
  vec3 c=mix(skyD,skyL,L);
  float glowY=exp(-abs(uv.y-hz)*14.);
  c+=mix(uSilver*.10+uAcc*.05,-uInk*.0+vec3(-.03),L)*glowY;
  float mx=fbm3(vec2(uv.x*2.2+3.,1.))*.16+fbm3(vec2(uv.x*7.,4.))*.04;
  float mt=hz+mx*.9;
  float mtn=smoothstep(mt+.002,mt-.002,uv.y)*step(hz,uv.y);
  c=mix(c,mix(uInk*.7+uSilver*.015,uPaper*.86,L),mtn);
  float rim=exp(-abs(uv.y-mt)*900.)*step(hz,uv.y);
  c+=mix(uSilver*.35,-vec3(.25),L)*rim*.6;
  if(uv.y<hz){
    float dy=hz-uv.y;
    float z=.35/dy;
    vec2 g=vec2(uv.x*z, z+uT*.9+uB*2.);
    vec2 gw=fwidth(g);
    vec2 gl=abs(fract(g)-.5);
    float line=max(smoothstep(gw.x*1.2,0.,gl.x-.0)*1.,smoothstep(gw.y*1.2,0.,gl.y));
    line=max(smoothstep(.5-gw.x*1.5,.5,1.-gl.x*2.+.5-.5),0.)*0.+line;
    float fade=exp(-z*.06);
    vec3 gc=mix(uSilver*.45,uInk*.9,L);
    vec3 floorC=mix(uInk*.6,uPaper*.92,L);
    c=mix(floorC,gc,line*fade*.85);
    c+=mix(uSilver*.12,vec3(0.),L)*exp(-dy*18.);
  }
  return c;
}`};

/* 线山：一层层山脊线，讲增长、讲数据 */
S.terrain = { name:'线山', tone:'dark', busy:.3, hdr:true, src:`
vec3 scene(vec2 uv, vec2 fc){
  vec3 c=uInk*.6+vec3(.002,.0025,.003)*(1.+uv.y);
  float A=asp();
  float px=1.6/uRes.y;
  const int N=46;
  float hit=0.; vec3 col=vec3(0.);
  for(int i=0;i<N;i++){
    float k=float(i)/float(N);
    float base=mix(-.62,.16,pow(k,.8));
    float x=uv.x/(1.-k*.55);
    float env=exp(-pow((x-.12)*1.5,2.))*.9+.1;
    float n=fbm(vec2(x*2.2+k*3.,k*6.+uT*.05));
    float pk=pow(max(n-.32,0.)*1.8,2.)*(.32+uB*.05)*env*(1.-k*.4);
    float y=base+pk;
    float d=abs(uv.y-y);
    float w=px*(1.4-k*.6);
    float ln=smoothstep(w,0.,d);
    float fade=(1.-k*.85);
    vec3 lc=mix(uSilver*.7,uSilver*.18,k)+uAcc*.12*smoothstep(.06,.2,pk)*(1.-k);
    if(hit<.5){ c=mix(c,lc,ln*fade); }
    if(uv.y<y-w){ hit=1.; break; }
  }
  return c;
}`};

/* 星球：点阵地球缓慢旋转，讲市场、讲全球 */
S.globe = { name:'星球', tone:'dark', busy:.3, hdr:true, src:`
vec3 scene(vec2 uv, vec2 fc){
  vec3 c=uInk*.55+vec3(.0,.002,.004)*(1.-length(uv));
  float A=asp();
  vec2 C=vec2(.46*A/1.7778,-.02); float R=.42+.03*uB;
  vec2 p=(uv-C)/R;
  float r2=dot(p,p);
  float atm=exp(-max(sqrt(r2)-1.,0.)*9.)*smoothstep(.85,1.,sqrt(r2));
  c+=uSilver*atm*.3;
  float orbit=abs(length(p*vec2(1.,3.2)-vec2(0.,.0))-1.35);
  float behind=step(0.,p.y)*step(r2,1.);
  c+=uSilver*.25*smoothstep(.012,0.,orbit)*(1.-behind);
  float ang=uT*.18; vec2 op=vec2(cos(ang),sin(ang)/3.2)*1.35;
  c+=vec3(1.)*exp(-length(p-op)*40.)*1.5*(1.-behind*step(0.,sin(ang)));
  if(r2<1.){
    float z=sqrt(1.-r2);
    vec3 n=vec3(p,z);
    float rot=uT*.05;
    float cr=cos(rot), sr=sin(rot);
    vec3 m=vec3(n.x*cr+n.z*sr,n.y,-n.x*sr+n.z*cr);
    float lat=asin(m.y), lon=atan(m.x,m.z);
    float rows=64.;
    float rid=floor((lat+1.5708)/3.14159*rows);
    float latc=(rid+.5)/rows*3.14159-1.5708;
    float cols=max(1.,floor(cos(latc)*rows*2.));
    float cid=floor((lon+3.14159)/6.28318*cols);
    float lonc=(cid+.5)/cols*6.28318-3.14159;
    vec2 dd=vec2((lon-lonc)*cos(latc),lat-latc)*rows/3.14159;
    float dot_=smoothstep(.32,.18,length(dd));
    vec3 q=vec3(cos(latc)*sin(lonc),sin(latc),cos(latc)*cos(lonc));
    float land=fbm(q.xy*2.1+q.z*1.3+vec2(4.,1.))+.25*fbm(q.zy*3.+2.);
    float isL=smoothstep(.56,.62,land);
    float city=step(.985,h21(vec2(rid,cid)+3.))*isL;
    vec3 L=normalize(vec3(-.6,.4,.7));
    float lit=.25+.75*max(dot(n,L),0.);
    vec3 dc=mix(uSilver*.10,uSilver*.95,isL)*lit;
    dc+=vec3(1.2,.95,.55)*city*2.;
    c=mix(c*.7+uInk*.2,c*.5+dc,dot_*mix(.35,1.,isL));
    c+=uSilver*pow(1.-z,3.)*.25;
  }
  return c;
}`};

/* 银液：流动的液态金属，高级、产品发布 */
S.metal = { name:'银液', tone:'dark', busy:.6, hdr:true, src:`
float hf(vec2 p){
  vec2 w=vec2(fbm3(p*.8+uT*.03),fbm3(p*.8+vec2(3.1,1.7)-uT*.025));
  return fbm(p*1.1+w*1.6+vec2(uT*.02,0.));
}
vec3 env(vec3 r){
  float b=smoothstep(.15,.35,r.y)*smoothstep(.75,.45,r.y);
  float b2=smoothstep(-.35,-.2,r.y)*smoothstep(-.05,-.2,r.y)*.35;
  float side=smoothstep(.6,.9,r.x)*.5;
  vec3 c=uInk*.6+uSilver*(b*1.1+b2+side*.6);
  c+=uAcc*.05*smoothstep(.8,1.,r.x);
  return c;
}
vec3 scene(vec2 uv, vec2 fc){
  vec2 p=uv*1.6;
  float e=.004;
  float h=hf(p);
  vec3 n=normalize(vec3(h-hf(p+vec2(e,0.)),h-hf(p+vec2(0.,e)),e*1.2));
  vec3 rd=normalize(vec3(uv*.4,-1.));
  vec3 r=reflect(rd,n);
  vec3 c=env(r)*(.55+.5*h);
  float spec=pow(max(r.y,0.),40.)*.6;
  c+=uSilver*spec;
  c*=.5+.7*smoothstep(-.9,.5,uv.x*.4+uv.y);
  return c*.85;
}`};

/* 光幕：光从上方穿过雾，讲转折、讲答案 */
S.light = { name:'光幕', tone:'dark', busy:.35, hdr:true, src:`
vec3 scene(vec2 uv, vec2 fc){
  vec2 src=vec2(.35*asp()/1.7778,.72);
  vec2 d=uv-src;
  float ang=atan(d.x,-d.y);
  float dist=length(d);
  float r1=fbm(vec2(ang*7.,uT*.05));
  float r2=fbm(vec2(ang*19.+3.,uT*.08));
  float rays=pow(r1*.65+r2*.45,3.)*1.6;
  float cone=smoothstep(1.,.15,abs(ang))*exp(-dist*.9);
  vec3 c=uInk*.7;
  float fog=fbm(uv*2.+vec2(uT*.02,0.));
  vec3 lc=vec3(1.,.99,.975);
  c+=lc*rays*cone*(.45+.6*fog)*.7;
  c+=lc*exp(-dist*7.)*.5;
  for(int i=0;i<3;i++){
    float s=6.+float(i)*5.;
    vec2 p=uv*s+vec2(0.,uT*(.05+float(i)*.03));
    p.x+=sin(p.y*.7+uT*.1)*.3;
    vec2 id=floor(p), f=fract(p)-.5;
    vec2 o=(h22(id)-.5)*.7;
    float m=step(.6,h21(id));
    c+=lc*m*smoothstep(.04,.0,length(f-o))*cone*2.2*(.4+.6*sin(uT+h21(id)*30.));
  }
  return c;
}`};

/* 沙丘：清晨沙丘，浅色温暖，适合讲故事、讲人 */
S.dunes = { name:'沙丘', tone:'light', busy:.3, src:`
vec3 scene(vec2 uv, vec2 fc){
  vec3 top=vec3(.86,.87,.89), hor=vec3(.975,.975,.97);
  vec3 c=mix(hor,top,smoothstep(-.1,.55,uv.y));
  vec2 sp=vec2(-.45,.12);
  c+=vec3(1.)*exp(-length(uv-sp)*5.)*.18;
  for(int i=0;i<6;i++){
    float k=float(i)/5.;
    float base=mix(.06,-.5,k);
    float x=uv.x*(1.+k*.6)+float(i)*1.7+uT*.004*(1.+k);
    float y=base+.07*(1.-k*.3)*(sin(x*1.3)+.6*sin(x*2.7+1.)+.35*fbm3(vec2(x*2.,k*5.)));
    float dy=.07*(1.3*cos(x*1.3)+1.62*cos(x*2.7+1.));
    float m=smoothstep(.0015,-.0015,uv.y-y);
    float light=smoothstep(-.4,.4,-dy);
    vec3 sand=mix(vec3(.76,.77,.79),vec3(.97,.97,.965),light);
    sand=mix(sand,hor,(1.-k)*.55);
    sand*=1.-.06*smoothstep(0.,.12,y-uv.y);
    float rip=sin((uv.x*90.+uv.y*30.)*(1.+k))*.5+.5;
    sand*=1.-.025*rip*k;
    c=mix(c,sand,m);
  }
  return c;
}`};

/* 网络：节点和连线，讲连接、讲生态 */
S.network = { name:'网络', tone:'theme', busy:.35, hdr:true, src:`
vec2 pt(vec2 id, float s){ vec2 h=h22(id+s); return .5+.38*vec2(sin(uT*.25*(.6+h.x)+h.y*6.28),cos(uT*.21*(.6+h.y)+h.x*6.28)); }
float seg(vec2 p, vec2 a, vec2 b){ vec2 pa=p-a, ba=b-a; float h=clamp(dot(pa,ba)/dot(ba,ba),0.,1.); return length(pa-ba*h); }
vec3 layer(vec2 uv, float sc, float s, float w){
  vec2 p=uv*sc; vec2 id=floor(p), f=fract(p);
  float ln=0., nd=0., gold=0.;
  vec2 P[9];
  int k=0;
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 o=vec2(x,y); P[k]=o+pt(id+o,s); k++; }
  for(int i=0;i<9;i++){
    float d=length(f-P[i]);
    nd+=smoothstep(.05,.02,d)*(.6+.4*h21(id+P[i]));
    gold+=step(.92,h21(floor(id+P[i])+s))*smoothstep(.06,.0,d);
    if(i!=4){ float L=length(P[4]-P[i]); float a=smoothstep(1.25,.4,L); ln+=a*smoothstep(w*sc,0.,seg(f,P[4],P[i])); }
  }
  for(int i=1;i<9;i+=2){ for(int j=0;j<2;j++){ int q=(i+2+j*4)%8; if(q==4) q=0; float L=length(P[i]-P[q]); ln+=.5*smoothstep(1.1,.4,L)*smoothstep(w*sc,0.,seg(f,P[i],P[q])); } }
  return vec3(min(ln,1.),min(nd,1.),min(gold,1.));
}
vec3 scene(vec2 uv, vec2 fc){
  float L=uLight;
  vec3 c=mix(uInk*.6+vec3(.002,.003,.004)*(1.-length(uv)),uPaper*(.95+.04*fbm(uv*1.5)),L);
  vec2 q=uv+vec2(uT*.006+uB*.05,0.);
  vec3 a=layer(q,3.2,0.,.0016);
  vec3 b=layer(q*1.0+3.,6.,9.,.0012);
  vec3 lc=mix(uSilver,uInk,L);
  float mask=smoothstep(-.9,.3,uv.x+uv.y*.2);
  c=mix(c,lc,(b.x*.12+b.y*.25)*mask);
  c=mix(c,lc,(a.x*.35+a.y*.8)*mask);
  c+=mix(uAcc,uAcc*.6,L)*(a.z*1.2+b.z*.4)*mask*(1.-L*.5);
  return c;
}`};

/* 金属徽章：世界线标志做成立体金属件（手册：金属质感用于立体字、徽章和片头），镜头缓慢环绕；封面、品牌、发布用 */
S.emblem = { name:'金属徽章', tone:'theme', busy:.25, hdr:true, src:`
float sdBox2(vec2 p, vec2 b){ vec2 d=abs(p)-b; return length(max(d,0.))+min(max(d.x,d.y),0.); }
float extr(float d2, float z, float h){ vec2 w=vec2(d2,abs(z)-h); return min(max(w.x,w.y),0.)+length(max(w,0.)); }
float gD=1., gN=1., gH=.236;
vec2 mapE0(vec3 p){
  vec2 c=vec2(.09,.09);
  float hr=.618*gN;
  float ring2=max(length(p.xy)-1.,-(length(p.xy-c)-hr));
  float slot2=sdBox2(p.xy-vec2(-.74,-.236),vec2(.34,.04*step(.5,gN)));
  ring2=max(ring2,-slot2);
  float ring=extr(ring2,p.z,.15)-.012;
  float disc=extr(length(p.xy-c)-max(hr-.018,0.),p.z+.07,.02);
  float bar=1e3;
  if(gH>-.43){ vec2 q=p.xy-vec2(clamp(p.x,-.43,min(gH,.236)),-.236); bar=length(vec3(q,p.z+.02))-.04; }
  vec2 r=vec2(ring,1.);
  if(disc<r.x) r=vec2(disc,2.);
  if(bar<r.x) r=vec2(bar,3.);
  return r;
}
vec2 mapE(vec3 p){ vec2 r=mapE0(p/gD); r.x*=gD; return r; }
vec3 nrmE(vec3 p){ vec2 e=vec2(.0015,-.0015); return normalize(e.xyy*mapE(p+e.xyy).x+e.yyx*mapE(p+e.yyx).x+e.yxy*mapE(p+e.yxy).x+e.xxx*mapE(p+e.xxx).x); }
vec3 envE(vec3 r, float L){
  vec3 base=mix(uInk*.6,uPaper*.75,L);
  float sb1=smoothstep(.55,.75,r.y)*smoothstep(.95,.7,r.y);
  float sb2=smoothstep(.6,.9,r.x)*smoothstep(-.3,.3,r.y)*.8;
  float sb3=smoothstep(-.7,-.95,r.x)*smoothstep(.4,-.2,r.y)*.35;
  float flo=smoothstep(-.1,-.6,r.y)*.12;
  return base+uSilver*(sb1*1.3+sb2+sb3)+uSilver*flo;
}
float cl01(float x){ return clamp(x,0.,1.); }
float ioE(float t){ t=cl01(t); return t<.5?4.*t*t*t:1.-pow(-2.*t+2.,3.)/2.; }
float outE(float t){ return 1.-pow(1.-cl01(t),5.); }
vec3 scene(vec2 uv, vec2 fc){
  float L=uLight, A=asp();
  vec3 bg=mix(uInk*1.35+vec3(.012,.013,.016)*(1.2-length(uv)),uPaper*(.9+.06*fbm(uv*1.3)),L);
  float intro=step(.5,uP.w), t=uT;
  vec2 C=vec2(.47*A/1.7778,-.02)+uP.xy;
  float S=.36*uP.z;
  float live=1.;
  if(intro>.5){
    /* 手册片头时间线：0.62–1.4 黑的世界长出，1.0–1.85 白的世界打开，0–1.65 线走进来，1.95–2.75 图形左移 */
    gD=max(outE((t-.62)/.78),.001); gN=outE((t-1.)/.85); gH=mix(-3.,.236,ioE(t/1.65));
    C=vec2(mix(0.,uP.x+.47,ioE((t-1.95)/.8)),-.02+uP.y);
    live=smoothstep(2.8,5.,t);
  }
  float yaw=(.38*sin(uT*.16)+.12*uB)*live, pit=(.16*sin(uT*.11+1.)-.05)*live;
  vec3 ro=vec3(0.,0.,4.2);
  vec2 sp=(uv-C)/S;
  vec3 rd=normalize(vec3(sp*.24,-1.));
  mat2 Ry=mat2(cos(yaw),-sin(yaw),sin(yaw),cos(yaw)), Rx=mat2(cos(pit),-sin(pit),sin(pit),cos(pit));
  ro.xz=Ry*ro.xz; rd.xz=Ry*rd.xz; ro.yz=Rx*ro.yz; rd.yz=Rx*rd.yz;
  float glow=exp(-max(length(sp)-.3,0.)*1.8);
  bg+=mix(uSilver*.06,vec3(-.03),L)*glow;
  float td=3.,m=0.;
  for(int i=0;i<90;i++){ vec2 h=mapE(ro+rd*td); if(h.x<.0006){m=h.y;break;} td+=h.x*.9; if(td>6.) break; }
  /* 片头里线从画面外走进来的那一段（圆外部分），1.85 秒后收进圆里 */
  float lineOut=0.;
  if(intro>.5 && t<1.95){
    float ly=-.236, hx=gH;
    float px=1.5/(uRes.y*S);
    lineOut=smoothstep(.037+px,.037-px,abs(sp.y-ly))*step(sp.x,hx)*(1.-smoothstep(1.75,1.95,t));
    lineOut*=step(gD*1.01,length(sp));
  }
  if(m==0.){
    float sh=smoothstep(1.4,.6,length(sp-vec2(.12,-.18)))*gD;
    vec3 b=bg*(1.-mix(.25,.18,L)*sh);
    return mix(b,mix(vec3(.92),uInk,L),lineOut);
  }
  vec3 p=ro+rd*td, n=nrmE(p), r=reflect(rd,n);
  float fr=pow(1.-max(dot(n,-rd),0.),5.);
  vec3 c;
  if(m<1.5){
    float brush=.85+.15*vn(vec2(atan(p.y,p.x)*80.,length(p.xy)*4.));
    vec3 tint=mix(vec3(1.05),vec3(.55),L);
    c=envE(r,L)*tint*brush*(.8+.3*fr);
  } else if(m<2.5){
    c=uPaper*mix(1.15,1.0,L)*(.85+.15*n.z);
  } else {
    c=uInk*1.2+envE(r,L)*.12;
  }
  float ao=clamp(mapE(p+n*.06).x/.06,0.,1.);
  c*=.6+.4*ao;
  return c;
}`};

/* 地平线：地平线上升起半个世界线圆环，像日出；
   地面上只有一条线伸向远方（世界线），镜头一直往前走。浅色默认，深色主题跟着变。 */
S.horizon = { name:'地平线', tone:'theme', busy:.18, src:`
vec3 scene(vec2 uv, vec2 fc){
  float L=uLight, A=asp();
  float hz=-.06;
  float ys=uv.y-hz;
  vec3 skyHi=mix(vec3(.10,.105,.115),vec3(.985,.985,.98),L), skyLo=mix(vec3(.19,.195,.21),vec3(.90,.905,.91),L);
  vec3 c=mix(skyLo,skyHi,smoothstep(0.,.6,ys));
  // 地平线上的圆环（半个，像太阳从地平线升起），按标志比例：内圆 0.618、向右上偏
  vec2 rc=vec2(.50*A/1.7778+uP.x,hz-.02+.05*smoothstep(0.,8.,uT)+uB*.03);
  float R=.36;
  vec2 q=(uv-rc)/R;
  float dO=length(q)-1., dI=length(q-vec2(.09,.09))-.618;
  float px=fwidth(dO)*1.2;
  float ring=smoothstep(px,-px,dO)*smoothstep(-px,px,dI);
  float above=smoothstep(-.002,.004,ys);
  vec3 ringC=mix(vec3(.34,.35,.37),vec3(.70,.715,.735),L);
  c=mix(c,ringC,ring*above*.9);
  c+=mix(vec3(.10),vec3(.03),L)*exp(-max(dO,0.)*9.)*above*(1.-ring);
  if(ys>0.) return c;
  // 地面
  float d=-ys, z=.5/max(d,.0005);
  float zt=z+uT*1.3+uB*2.5;
  vec3 g=mix(vec3(.075,.078,.085),vec3(.93,.93,.925),L);
  g*=mix(1.,.94,smoothstep(.0,.5,d));
  // 一层层很淡的横向等高线
  float k=fract(zt*.18); float lw=fwidth(zt*.18)*1.2;
  g=mix(g,g*mix(1.35,.9,L),smoothstep(lw,0.,min(k,1.-k))*exp(-z*.04)*.6);
  // 一条线：从脚下伸向圆环正下方，带一点缓慢的弯
  float target=(rc.x)*z;
  float xg=uv.x*z;
  float bend=.35*sin(zt*.09)*(1.-exp(-z*.06))*exp(-z*.035);
  float lineX=target*(1.-exp(-z*.5))+bend;
  float dl=abs(xg-lineX)/z;
  float w=.0022+.026*d;
  float ln=smoothstep(w,w*.3,dl);
  vec3 lnC=mix(vec3(.85,.86,.88),vec3(.10,.105,.115),L);
  g=mix(g,lnC,ln*.95);
  g+=mix(vec3(.25),vec3(0.),L)*exp(-dl/w*.25)*.15;
  // 远处雾
  g=mix(g,skyLo,1.-exp(-z*.012));
  return g;
}`};
S.road = S.horizon;

/* 天空展厅：明亮的天空 + 一块无限延伸的白地板和透视格，东西像摆在展厅里。
   palette:"sunset" 黄昏，"night" 夜晚（字变白）。默认白天，浅色。 */
S.sky = { name:'天空展厅', tone:'light', busy:.15, src:`
vec3 scene(vec2 uv, vec2 fc){
  float A=asp(); float m=uP.w;
  float hz=-.10;
  float ys=uv.y-hz;
  vec3 dTop=vec3(.70,.72,.755), dHz=vec3(.985,.982,.97);
  vec3 sTop=vec3(.60,.62,.65), sHz=vec3(.84,.85,.87);
  vec3 nTop=vec3(.055,.058,.066), nHz=vec3(.19,.195,.21);
  float m1=clamp(m,0.,1.), m2=clamp(m-1.,0.,1.);
  vec3 top=mix(mix(dTop,sTop,m1),nTop,m2), hzc=mix(mix(dHz,sHz,m1),nHz,m2);
  vec3 c=mix(hzc,top,pow(smoothstep(0.,.75,ys),.8));
  vec2 sun=vec2(-.62*A/1.7778-uP.x*.12,.32);   /* uP.x 镜头左右，uP.z 往前走了多远（连续世界用） */
  float sd=length(uv-sun);
  vec3 sunc=mix(mix(vec3(1.,.96,.84),vec3(1.,.93,.78),m1),vec3(.86,.87,.89),m2);   /* 太阳光晕带一点品牌金 */
  c+=sunc*(exp(-sd*2.6)*mix(.42,.15,m2)+exp(-sd*9.)*mix(.35,.1,m2)+smoothstep(.06,.045,sd)*mix(.5,.5,m2));
  c+=uAcc*.10*exp(-abs(ys)*22.)*(1.-m2)*smoothstep(1.2,0.,abs(uv.x-sun.x*.6));   /* 地平线一道暖光 */
  float cl=fbm(vec2(uv.x*1.1+uP.x*.35+uP.z*.01+uT*.006,uv.y*3.2)+3.);
  float cloud=smoothstep(.46,.76,cl)*smoothstep(-.02,.25,ys);
  float clLit=smoothstep(.3,-.4,dot(normalize(uv-sun),vec2(1.,.2)))*.5+.5;
  c=mix(c,mix(vec3(1.,.99,.97),hzc,.15)*mix(1.,.35,m2)*(.88+.14*clLit),cloud*mix(.72,.3,m2));
  { vec2 sp=fc/uRes.y*80.; vec2 id=floor(sp); float h=h21(id); c+=vec3(.9)*m2*step(.99,h)*smoothstep(.15,.0,length(fract(sp)-.5))*smoothstep(.05,.3,ys); }
  if(ys<0.){
    float d=-ys; float z=.6/d; float xg=(uv.x+uP.x*.9)*z; float zt=z+uT*.15+uB*.6+uP.z;
    vec3 fl=mix(mix(vec3(.955,.955,.95),vec3(.78,.79,.81),m1),vec3(.12,.125,.135),m2);
    fl*=.9+.1*smoothstep(0.,.5,d);
    vec2 gg=vec2(xg,zt)*1.2; vec2 gw=fwidth(gg); vec2 gl=abs(fract(gg)-.5);
    float grid=max(smoothstep(gw.x*1.5,0.,gl.x),smoothstep(gw.y*1.5,0.,gl.y));
    fl=mix(fl,fl*mix(.86,1.8,m2),grid*exp(-z*.05));
    fl+=sunc*.08*exp(-length(vec2(uv.x-sun.x*.4,d*3.))*2.);
    c=mix(fl,hzc,1.-exp(-z*.02));
    c=mix(c,hzc,smoothstep(.04,0.,d)*.6);
  }
  return c;
}`};

/* 世界：每一章一个有颜色、有空间的世界。
   uP.w 选世界：0 晨海（金色天空 + 深青海面）、1 晴空（蓝天白云 + 浅地面透视格）、2 金沙（黄昏沙丘）、3 夜空（深蓝 + 星河 + 地平线微光）。
   uP.x 镜头左右、uP.z 往前走了多远（章内连续移动用）、uB 分拍时镜头往前推。字色：0/3 白字，1/2 黑字。 */
S.world = { name:'世界', tone:'theme', busy:.25, hdr:true, src:`

/* 纪念碑：Blender 渲染的世界线 3D 标志，立在远处地平线上（贴图放在一个朝向镜头的平面上，跟着透视和雾变化）。
   地面上一条细光线从脚下伸向它 = 世界线。 */
float swv(vec2 p){ float h=0.,a=.5,f=.18; vec2 d=vec2(1.,.3); mat2 R=mat2(.8,.6,-.6,.8);
  for(int i=0;i<5;i++){ float x=dot(d,p)*f+uT*.5*(1.+float(i)*.4); float w=1.-abs(sin(x+vn(p*f*.6+float(i)*3.1)*2.)); h+=a*w*w; d=R*d; f*=1.9; a*=.42; } return h; }
const float MR=13.; const vec3 MC=vec3(34.,13.,140.);
const float LFILL=.6745;                     // 贴图里标志直径占画面的比例
vec4 logoHit(vec3 ro, vec3 rd, out float tq){
  tq=1e9; if(uHasLogo<.5 || rd.z<=0.) return vec4(0.);
  tq=(MC.z-ro.z)/rd.z; if(tq<=0.) return vec4(0.);
  vec3 p=ro+rd*tq;
  vec2 uv=(p.xy-MC.xy)/(2.*MR/LFILL)+.5;
  if(uv.x<0.||uv.y<0.||uv.x>1.||uv.y>1.) return vec4(0.);
  vec4 c=texture(uLogo,uv);
  c.rgb=pow(c.rgb,vec3(2.2));
  return c;
}
float lineGlow(vec2 xz, float t, vec3 ro){
  vec2 a=vec2(ro.x+.6,ro.z+22.), b=vec2(MC.x,MC.z-MR*.15);   // 从中景伸向纪念碑
  vec2 pa=xz-a, ba=b-a; float h=clamp(dot(pa,ba)/dot(ba,ba),0.,1.);
  float d=length(pa-ba*h);
  float w=t*1.8/(uRes.y*1.25);                                // 屏幕上固定约 2 像素宽
  return smoothstep(w*1.6,w*.5,d)*smoothstep(0.,.08,h)*smoothstep(1.,.9,h)*step(0.,dot(pa,ba));
}
vec3 skyOf(int W, vec3 rd, vec3 sd){
  float y=max(rd.y,0.), s=max(dot(rd,sd),0.);
  vec3 c;
  if(W==0){ c=mix(vec3(.02,.05,.13),vec3(.004,.01,.035),smoothstep(0.,.5,y))+vec3(1.,.42,.14)*exp(-y*14.); c+=vec3(1.1,.5,.2)*pow(s,24.)*.4+vec3(2.2,1.6,1.)*pow(s,900.)*4.; }
  else if(W==1){ c=mix(vec3(.62,.78,.96),vec3(.06,.26,.70),pow(y,.42)); c+=vec3(1.,.98,.92)*pow(s,14.)*.35+vec3(1.6)*pow(s,900.)*3.; }
  else if(W==2){ c=mix(vec3(1.06,.74,.44),vec3(.48,.40,.62),pow(y,.5)); c+=vec3(1.4,.9,.5)*pow(s,8.)*.7+vec3(2.,1.5,1.)*pow(s,600.)*4.; }
  else { c=mix(vec3(.10,.13,.26),vec3(.012,.018,.05),pow(y,.4)); c+=vec3(.5,.55,.9)*pow(s,6.)*.12; }
  // 云 / 星
  vec2 cp=rd.xz/(rd.y+.08)*.8+vec2(uP.x*.4+uP.z*.03+uT*.006,0.);
  float cl=smoothstep(.5,.82,fbm(cp*.55));
  vec3 cc=W==0?vec3(.10,.10,.16)+vec3(.9,.45,.22)*pow(s,4.):W==1?vec3(1.04):W==2?vec3(1.1,.78,.55):vec3(.14,.16,.26);
  c=mix(c,cc*(.85+.3*pow(s,3.)),cl*smoothstep(.0,.2,rd.y)*(W==1?.8:W==0?.4:.6));
  if(W==3){ vec2 g=rd.xy/(rd.z+1.)*160.; vec2 id=floor(g); vec2 f=fract(g)-.5; float h=h21(id);
    c+=vec3(.9,.92,1.)*step(.985,h)*exp(-dot(f,f)*60.)*1.6*smoothstep(.02,.15,rd.y);
    c+=vec3(.25,.3,.5)*fbm(rd.xy*3.+3.)*smoothstep(.1,.6,rd.y)*.18; }
  return c;
}
vec3 scene(vec2 uv, vec2 fc){
  int W=int(uP.w+.5);
  vec3 sd=W==0?normalize(vec3(.1,.04,1.)):W==1?normalize(vec3(-.5,.55,1.)):W==2?normalize(vec3(.08,.07,1.)):normalize(vec3(.2,.3,1.));
  vec3 ro=vec3(uP.x*3.+sin(uT*.11)*.9,1.6+uB*.25+sin(uT*.083)*.18,uT*.75+uP.z*1.5+uB*.8);   // 每页镜头缓慢前推 + 轻轻漂移
  vec3 rd=normalize(vec3(uv.x+uP.x*.15,uv.y-.06,1.25));
  vec3 c; float t=1e9;
  if(rd.y>0.){ c=skyOf(W,rd,sd); }
  else {
  t=ro.y/(-rd.y); vec3 p=ro+rd*t;
  if(W==0){ // 晨海
    float e=.04+t*.002, hc=swv(p.xz);
    vec3 n=normalize(vec3(hc-swv(p.xz+vec2(e,0.)),e*1.4,hc-swv(p.xz+vec2(0.,e))));
    n=normalize(mix(n,vec3(0,1,0),smoothstep(20.,120.,t)*.8));
    vec3 rf=reflect(rd,n); rf.y=abs(rf.y);
    float fr=.03+.97*pow(1.-max(dot(n,-rd),0.),5.);
    c=mix(vec3(.002,.012,.025)+vec3(.005,.03,.04)*max(hc-.4,0.),skyOf(0,rf,sd),fr);
    c+=vec3(2.2,1.5,.8)*pow(max(dot(rf,sd),0.),260.)*2.;
  } else if(W==2){ // 金沙：沙丘起伏 + 受光面
    float h=fbm(p.xz*.08)*3.;
    vec2 e=vec2(.3,0.);
    vec3 n=normalize(vec3(h-fbm((p.xz+e.xy)*.08)*3.,.25,h-fbm((p.xz+e.yx)*.08)*3.));
    float lit=clamp(dot(n,normalize(vec3(sd.x,.4,sd.z))),0.,1.);
    c=mix(vec3(.42,.24,.16),vec3(1.1,.74,.44),lit);
    c*=.92+.08*sin(p.x*3.+p.z*1.2+fbm(p.xz*.3)*4.);
  } else if(W==1){ // 晴空：浅地面 + 透视格
    vec2 gg=p.xz*.6; vec2 gw=fwidth(gg); vec2 gl=abs(fract(gg)-.5);
    float grid=max(smoothstep(gw.x*1.5,0.,gl.x),smoothstep(gw.y*1.5,0.,gl.y));
    c=vec3(.90,.92,.95)*(.94+.06*fbm(p.xz*.1));
    c=mix(c,vec3(.55,.66,.82),grid*exp(-t*.04)*.75);
    c+=vec3(.2,.35,.6)*.06*exp(-t*.02);
  } else { // 夜：暗地面 + 发光细格
    vec2 gg=p.xz*.5; vec2 gw=fwidth(gg); vec2 gl=abs(fract(gg)-.5);
    float grid=max(smoothstep(gw.x*1.4,0.,gl.x),smoothstep(gw.y*1.4,0.,gl.y));
    c=vec3(.012,.016,.035)+vec3(.15,.22,.5)*grid*exp(-t*.05)*.5;
  }
  // 物体落在地上的影子（贴地的环境光遮蔽）
  { // 纪念碑脚下的柔和接触阴影
    vec2 dq=(p.xz-MC.xz)/vec2(MR*.9,MR*.35); c*=1.-.35*exp(-dot(dq,dq)*1.6); }
  { // 世界线：一条细光线从脚下伸向纪念碑
    float g=lineGlow(p.xz,t,ro);
    vec3 lc=W==1?vec3(.10,.11,.14):W==2?vec3(1.,.82,.55):vec3(1.,.93,.80);
    c=mix(c,lc*(W==1?1.:1.4),g*(W==1?.4:.45)); }
  if(W==0||W==1){ // 倒影：海面清楚一些，晴空地面淡淡的
    vec3 rr=reflect(rd,vec3(0.,1.,0.)); float tr; vec4 lr=logoHit(p,rr,tr);
    float k=W==0?.22:.08;
    float fadeDown=smoothstep(MC.y*1.4,0.,(p.y+rr.y*tr));   // 倒影越往下越淡
    c=mix(c,lr.rgb*.75,lr.a*k*exp(-t*.006));
  }
  vec3 fogc0=skyOf(W,normalize(vec3(rd.x,.0,rd.z)),sd);
  c=mix(c,fogc0,1.-exp(-t*(W==1?.014:W==0?.007:.02)));
  }
  // 纪念碑（在地面之前才画）
  { float tq; vec4 lg=logoHit(ro,rd,tq);
    if(lg.a>0. && tq<t){
      vec3 hz=skyOf(W,normalize(vec3(rd.x,.0,rd.z)),sd);
      vec3 tint=mix(vec3(1.),normalize(hz+.05)*1.6,.18);
      vec3 oc=lg.rgb*tint*(W==3?.5:1.);
      oc=mix(oc,hz,1.-exp(-tq*(W==1?.0045:W==0?.0025:.006)));
      c=mix(c,oc,lg.a);
    } }
  // 空气里的光尘：分布在近、中、远好几层（固定在世界里），镜头一动，近快远慢，纵深就出来了；近处的虚，像镜头景深
  for(int i=1;i<=7;i++){
    float zp=(floor(ro.z/7.)+float(i))*7.;
    float tp=(zp-ro.z)/rd.z; if(tp<=.5) continue;
    vec3 q=ro+rd*tp; q.y+=uT*.12+float(i)*1.7; q.x+=sin(uT*.07+float(i))*.6;
    vec2 g=q.xy*.55; vec2 id=floor(g); vec2 f=fract(g)-.5;
    float h=h21(id+vec2(zp*.13,zp*.07)); if(h<(W==3?.93:.88)) continue;
    vec2 o=(h22(id+zp*1.31)-.5)*.6;
    float r=length(f-o)/.55;
    float blur=clamp(abs(tp-14.)/16.,0.,1.);
    float sz=.04+.07*fract(h*17.)+blur*.1;
    float a=smoothstep(sz,sz*(.15+.6*blur),r)*(1.-.55*blur)*smoothstep(1.,4.,tp)*exp(-tp*.025)*smoothstep(-.2,1.5,q.y-uT*.12-float(i)*1.7);
    vec3 pc=W==3?vec3(.75,.85,1.):W==1?vec3(1.):vec3(1.,.93,.8);
    c+=pc*a*(W==1?.4:W==3?.22:.45);
  }
  return c;
}`};

/* 摄影棚：给 3D 标志当底的浅色棚拍背景（纸白，标志后面一团柔光，四周微微压暗）。深色主题时变成石墨灰。 */
S.studio = { name:'摄影棚', tone:'theme', busy:.04, src:`
vec3 scene(vec2 uv, vec2 fc){
  float L=uLight;
  vec2 C=vec2(.47*asp()/1.7778,-.02)+uP.xy;
  vec3 hi=mix(vec3(.17,.175,.185),vec3(.992,.992,.988),L), lo=mix(vec3(.075,.078,.085),vec3(.885,.888,.895),L);
  float r=length((uv-C)*vec2(.78,1.));
  vec3 c=mix(hi,lo,smoothstep(.12,1.35,r*(1.+.04*sin(uT*.3))));
  c=mix(c,c*mix(.86,.95,L),smoothstep(-.2,-.62,uv.y)*.5);
  c*=.985+.015*fbm(uv*1.4+uT*.01);
  return c;
}`};

/* 版面（刊物风格）：纸面上一层细点阵，点的大小随一道很慢的波起伏，像印刷网点在呼吸；每 8 格一条发丝网格线。
   uP.x 点阵强度，uP.y 遮罩（1 = 把点阵推到右下角、让出左上的文字区），uP.w 0 纸白 / 2 金黄整版。深色页自动变墨黑底白点。 */
S.folio = { name:'版面', tone:'theme', busy:.02, src:`
vec3 scene(vec2 uv, vec2 fc){
  float L=uLight, G=step(1.5,uP.w);
  vec3 base=mix(uInk, uPaper*.985, L);
  base=mix(base,uAcc,G);
  vec3 dc=mix(vec3(.92), uInk, max(L,G));
  float k=uRes.y/1080.;
  float cell=30.*k;
  vec2 g=fc/cell; vec2 id=floor(g); vec2 f=fract(g)-.5;
  vec2 q=id*cell/uRes.y;
  float w=fbm3(q*1.3+vec2(uT*.025,-uT*.018)+uB*.3);
  float wave=.5+.5*sin((q.x*.9-q.y*.55)*4.4-uT*.32);
  float m=clamp(w*.8+wave*.55-.45,0.,1.);
  vec2 pq=fc/uRes;
  float reg=mix(1.,smoothstep(.30,.98,pq.x+.25*(1.-pq.y))*.9+.1,uP.y);
  float r=mix(.05,.19,m*m);
  float px=.75/cell;
  float dt=smoothstep(r+px,r-px,length(f));
  float a=dt*uP.x*reg*mix(.07,.26,m)*mix(1.,.9,G);
  vec3 c=mix(base,dc,a);
  /* 发丝网格：每 8 格一条，很淡，只在点阵出现的区域 */
  vec2 gl=abs(fract(g/8.+.5/8.)-.5)*8.*cell;
  float ln=max(smoothstep(.9*k,0.,gl.x),smoothstep(.9*k,0.,gl.y));
  c=mix(c,dc,ln*.05*uP.x*reg);
  c*=.992+.016*fbm3(uv*1.1+uT*.01);
  return c;
}`};

/* 纸页（杂志风格）：暖米白纸面 + 细纸纹；封面、章节、大字页上有一层很淡的等高线，像地图印在纸上，几乎不动。
   内容页（uP.x = 0）就是一张干净的纸。uP.y 把等高线推到右边让出文字区；uP.w 2 = 金黄整版。深色页变墨黑纸。 */
S.press = { name:'纸页', tone:'theme', busy:.0, src:`
vec3 scene(vec2 uv, vec2 fc){
  float L=uLight, G=step(1.5,uP.w);
  vec3 base=mix(mix(uInk,uPaper,L),uAcc,G);
  vec3 lc=mix(vec3(.80),uInk,max(L,G));
  float gr=vn(fc*.9)*.55+vn(fc*.23)*.45;
  float fib=vn(fc*vec2(.18,2.4))*vn(fc*vec2(2.2,.16));
  vec3 c=base*(.988+.018*gr-.012*fib);
  if(uP.x>0.){
    vec2 p=uv*1.15+vec2(uT*.004,-uT*.003);
    float h=fbm(p*1.05+3.1)+.28*uv.y-.12*uv.x;
    float k=h*15.;
    float w=fwidth(k);
    float ln=smoothstep(1.5*w,.4*w,abs(fract(k+.5)-.5));   // 每条等高线约 1px
    float major=step(abs(mod(floor(k+.5),5.)),.5);
    vec2 pq=fc/uRes;
    float reg=mix(1.,smoothstep(.28,.92,pq.x),uP.y);
    float dk=1.-smoothstep(.04,.3,dot(base,vec3(.2126,.7152,.0722)));   // 深色纸上线更淡
    c=mix(c,lc,ln*uP.x*reg*mix(.055,.12,major)*mix(1.,.38,dk));
  }
  return c;
}`};

/* 纯色：不放动态背景，字最清楚 */
S.plain = { name:'纯色', tone:'theme', busy:0, plain:true, src:'' };

return { HEAD, TAIL, S };
})();
