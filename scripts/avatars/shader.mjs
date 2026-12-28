// Turns one person's look into a fragment shader: a bust modelled as a signed distance field, then path traced
// as liquid chrome and bottle-green glass in the site's softbox studio. Head space: x right, y up, z to the viewer, head about 2 tall.

const f = (n) => { const s = String(+(+n).toFixed(4)); return /[.e]/.test(s) ? s : s + "."; };
const v3 = (a) => `vec3(${a.map(f).join()})`;

const LIB = `
float smin(float a,float b,float k){float h=max(k-abs(a-b),0.)/k;return min(a,b)-h*h*k*.25;}
float smax(float a,float b,float k){return -smin(-a,-b,k);}
float ell(vec3 p,vec3 r){float a=length(p/r),b=length(p/(r*r));return a*(a-1.)/max(b,1e-3);}
float cap(vec3 p,vec3 a,vec3 b,float r,float s){vec3 q=p-a,e=b-a;float h=clamp(dot(q,e)/dot(e,e),0.,1.);return length(q-e*h)-mix(r,s,h);}
float box2(vec2 p,vec2 b,float r){vec2 q=abs(p)-b+r;return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}
vec3 h3(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.xxy+p.yxx)*p.zyx);}
float bubbles(vec3 p){vec3 i=floor(p),u=fract(p);float d=1.;for(int x=-1;x<2;x++)for(int y=-1;y<2;y++)for(int z=-1;z<2;z++){vec3 g=vec3(x,y,z);d=smin(d,length(g+.5+.38*(h3(i+g)*2.-1.)-u),.16);}return sqrt(max(.0,1.-d*d*1.25));}
float ridge(float x){float s=sin(x);return sqrt(s*s+.03);}
// combed strands: rounded ribbons that fan out from a pole on the scalp
float comb(vec3 q,vec3 pole,float n,float bend){
  vec3 w=normalize(pole),u=normalize(cross(w,vec3(.13,.21,.97))),v=cross(w,u),p=q-vec3(0,.2,-.15);
  float t=dot(p,w),l=length(p);float a=atan(dot(p,v),dot(p,u))+bend*(1.-t/l);
  float fall=smoothstep(.0,.5,length(p-w*t)/l);
  return fall*(.62*ridge(a*n*.5)+.38*ridge(a*n*1.0+1.3+sin(a*3.)))-.35;
}
`;

const face = (k) => `
float LID(float x){float e=(x-.285)/.16;return ${f(0.005)}-.062*(1.-e*e)+.03*e*${f(k.tilt)};}
float face(vec3 q){ // calm on purpose: one inflated oval, a nose that fades out, a crease for each closed lid
  vec3 a=vec3(abs(q.x),q.yz);
  float d=ell(q-vec3(0,.26,-.14),vec3(${f(0.73 * k.w)},.80,.86));
  d=smin(d,ell(q-vec3(0,${f(-0.24 * k.l)},.09),vec3(${f(0.635 * k.jaw)},${f(0.68 * k.l)},.64)),.42);
  d=smin(d,ell(q-vec3(0,${f(-0.68 * k.l)},.36),vec3(${f(0.25 * k.chin)},.22,.24)),.45);
  d=smax(d,-ell(a-vec3(.31,.07,1.12),vec3(.36,.19,.40)),.46);
  float n=cap(q,vec3(0,.26,.60),vec3(0,${f(-0.13 * k.nose)},${f(0.755 + 0.05 * k.nose)}),.05,${f(0.075 * k.nw)});
  d=smin(d,n,.33);
  float win=smoothstep(.19,.10,abs(a.x-.285))*smoothstep(.35,.5,q.z);
  d-=win*.016*exp(-pow((a.y-LID(a.x)-.045)/.055,2.));
  float my=-.50+${f(1.3 * k.smile)}*a.x*a.x;
  d+=${f(0.011 * k.mouth)}*exp(-pow((q.y-my)/.022,2.))*smoothstep(.17,.05,a.x)*smoothstep(.4,.6,q.z);
  vec3 r=a-vec3(${f(0.735 * k.w)},-.0,-.10);r.xz*=rot(.42);r.yz*=rot(-.12);
  float ear=smax(ell(r,vec3(.075,.205,.125)),-ell(r-vec3(.07,.03,.015),vec3(.06,.12,.07)),.05);
  return smin(d,ear,.05);
}`;

const defaults = { w: 1, l: 1, jaw: 1, chin: 1, cheek: 1, nose: 1, nw: 1, mouth: 1, smile: 0.7, tilt: 0.6, arch: 0, brow: 1, lash: 1, neck: 1, build: 1, yaw: 0, pitch: 0, roll: 0, dark: 0.36 };

/** Hair pieces. Each adds to float h (distance) from q (head space), s (scalp distance), F (face distance). */
const SCALP = (k, t) => `ell(q-vec3(0,.28,-.17),vec3(${f(0.735 * k.w + t)},${f(0.80 + t)},${f(0.885 + t)}))`;
const parting = (x) => (x === null ? "" : `c+=.075*exp(-pow((q.x-(${f(x)}))/.028,2.))*smoothstep(-.35,.1,q.z)*step(.2,q.y);`);
const hairParts = {
  // short hair: a cap over the scalp cut by a tilted plane
  cap: (k, { t = 0.07, line = 0.66, slope = 1.25, pole = [0, 0.8, 0.3], n = 26, bend = 0.4, amp = 0.03, peak = 0, soft = 0.15, part = null } = {}) => `{
    float c=${SCALP(k, t)}-${f(amp)}*comb(q,${v3(pole)},${f(n)},${f(bend)});
    ${parting(part)}
    float cut=(${f(line)}+${f(slope)}*(q.z-.60)-q.y-${f(peak)}*exp(-q.x*q.x*30.)+.10*q.x*q.x${part === null ? "" : `+.13*exp(-pow((q.x-(${f(part)}))/.24,2.))`})/${f(Math.hypot(1, slope))};
    h=smin(h,smax(c,cut,${f(soft)}),.08);}`,
  // a mass of hair on top, combed
  mass: (k, { at = [0, 0.92, 0.2], r = [0.6, 0.28, 0.6], turn = 0, tip = 0, pole = [-0.6, 0.7, 0.3], n = 22, bend = 0.6, amp = 0.045, k: join = 0.16 } = {}) => `{
    vec3 m=q-${v3(at)};m.xy*=rot(${f(turn)});m.yz*=rot(${f(tip)});
    h=smin(h,ell(m,${v3(r)})-${f(amp)}*comb(q,${v3(pole)},${f(n)},${f(bend)}),${f(join)});}`,
  // hair that falls: the scalp drawn downward, opened around the face
  fall: (k, { t = 0.12, len = 1.6, flare = 0.1, ow = 0.6, oh = 0.82, ox = 0, oy = -0.14, front = 0.1, wave = 0, wf = 7, n = 30, pole = [0, 0.75, 0.55], amp = 0.035, sq = 0, tuck = 0, soft = 0.24, open = true, part = null } = {}) => `{
    vec3 g=q;float dn=max(0.,.28-q.y);
    g.x+=${f(wave)}*sin(q.y*${f(wf)}+sign(q.x)*.8)*smoothstep(.1,.9,dn);g.z+=${f(wave * 0.8)}*cos(q.y*${f(wf)}+1.)*smoothstep(.1,.9,dn);
    g.x/=1.+${f(flare)}*smoothstep(0.,1.6,dn)-${f(tuck)}*exp(-pow((q.y+.75)/.4,2.));
    vec3 e=g;e.y-=clamp(g.y-.28,${f(-len)},0.);
    float az=atan(g.x,g.z+.25);
    float low=.62*ridge(az*${f(n * 0.5)}+sin(q.y*2.)*.3)+.38*ridge(az*${f(n)}+1.+q.y*.8)-.35;
    float c=${SCALP(k, t).replaceAll("q-", "e-")}-${f(amp)}*mix(comb(q,${v3(pole)},${f(n)},.2),low,smoothstep(.0,.55,dn));
    c=smax(c,-(q.y+${f(len - 0.28 + 0.55)}),.3);
    float dy=q.y-(${f(oy)});dy=min(0.,dy+${f(open ? len + 0.6 : 0)})+max(0.,dy);
    vec2 o=vec2(q.x-(${f(ox)})*smoothstep(-.4,.4,q.y),dy)/vec2(${f(ow)}*mix(.72,1.,smoothstep(-1.1,-.35,q.y)),${f(oh)});
    float op=(1.-pow(pow(abs(o.x),2.+${f(sq)})+pow(abs(o.y),2.+${f(sq)}),1./(2.+${f(sq)})))*${f(Math.min(ow, oh))};
    ${parting(part)}
    c=smax(c,smin(op,q.z-(${f(front)}),.1),${f(soft)});
    h=smin(h,c,.06);}`,
  curls: (k, { t = 0.12, size = 4.2, amp = 0.13, line = 0.62, slope = 1.15, len = 0, soft = 0.16, up = 0 } = {}) => `{
    vec3 e=q;e.y-=clamp(q.y-.28,${f(-len)},0.);e.x*=1.+.22*smoothstep(-.35,-1.1,q.y);
    float c=${SCALP(k, t).replaceAll("q-", "e-")};c-=${f(up)}*smoothstep(.4,1.,q.y);
    float cut=(${f(line)}+${f(slope)}*(q.z-.60)-q.y)/${f(Math.hypot(1, slope))};
    ${len ? `cut=min(cut,max(q.z-.12,-q.y-${f(len)}));` : ""}
    c=smax(c,cut,${f(soft)});
    if(c<.3)c-=${f(amp)}*bubbles(q*${f(size)}+3.7);
    h=smin(h,c,.05);}`,
  bun: (k, { at = [0, 1.12, -0.35], r = 0.34, twist = 5 } = {}) => `{
    vec3 b=q-${v3(at)};float a=atan(b.y,b.x);
    h=smin(h,ell(b,vec3(1.,.86,.9)*${f(r)})-.035*ridge(a*${f(twist / 2)}+length(b.xy)*9.),.07);}`,
  braid: (k, { x = 0.62, top = -0.55, z = 0.12, n = 8, r = 0.17, out = 0.12 } = {}) => `{
    for(int i=0;i<${n};i++){float j=float(i),u=j/${f(n - 1)};float sd=mod(j,2.)<1.?1.:-1.;
      vec3 b=q-vec3(${f(x)}+${f(out * Math.sign(x))}*sin(u*2.4)+sd*.052,${f(top)}-j*.165,${f(z)}+.42*smoothstep(0.,.5,u));
      b.xy*=rot(sd*.62);h=smin(h,ell(b,vec3(.76,1.,.8)*${f(r)}*(1.-.25*u)),.035);}}`,
  tail: (k, { a = [0.2, 0.75, -0.95], b = [0.9, 0.2, -0.7], c = [1.0, -1.0, -0.35], r = 0.24 } = {}) => `{
    float t=smin(cap(q,${v3(a)},${v3(b)},${f(r * 0.75)},${f(r)}),cap(q,${v3(b)},${v3(c)},${f(r)},${f(r * 0.45)}),.2);
    h=smin(h,t-.03*ridge(atan(q.x-.8,q.z+.5)*7.+q.y*1.5),.06);}`,
  beard: (k, { t = 0.055, line = 0, long = 0, n = 44, chinOnly = 0, tache = 1, amp = 0.012 } = {}) => `{
    float ax=abs(q.x);
    float cut=q.y-(${f(line)}-.43+${chinOnly ? "0." : "1.15*pow(max(0.,ax-.24),1.35)"}${tache ? "+.075*exp(-pow((ax-.10)/.13,2.))" : "-.10*smoothstep(.26,.05,ax)"});
    cut=smax(cut,-q.z-.02,.1);
    ${chinOnly ? "cut=smax(cut,ax-.24,.08);" : ""}
    float c=F-${f(t)}*smoothstep(-.02,.24,-cut)-${f(amp)}*(ridge(atan(q.x,q.z-.1)*${f(n * 0.5)}+q.y*sign(q.x)*1.6)-.4);
    ${long ? `c=smin(c,ell(q-vec3(0,${f(-0.80 - long * 0.36)},.40),vec3(${f(0.42 - long * 0.06)},${f(0.27 + long * 0.45)},.30))-.022*ridge(q.x*24.+sin(q.y*5.)*.5),.2);` : ""}
    h=smin(h,smax(c,cut,.05),.03);}`,
  tache: (k, { r = 0.045, w = 0.2, drop = 0.07, curl = 0 } = {}) => `{vec3 a=vec3(abs(q.x),q.yz);
    float c=smin(cap(a,vec3(.03,-.365,.83),vec3(${f(w * 0.6)},${f(-0.385)},.79),${f(r * 0.8)},${f(r)}),cap(a,vec3(${f(w * 0.6)},-.385,.79),vec3(${f(w)},${f(-0.385 - drop + curl)},.70),${f(r)},${f(r * 0.4)}),.04);
    h=smin(h,c-.008*ridge(a.x*38.+a.y*26.),.03);}`,
};

/** Coverings: distance float c from q. */
const wraps = {
  turban: ({ side = 1 } = {}) => `{
    vec3 g=q-vec3(0,.60,-.12);g.yz*=rot(-.16);
    float c=ell(g,vec3(.93,.70,1.0));
    float x=g.x-${f(0.1 * side)}*g.y;
    float s=(g.y+.62*sqrt(x*x+.004)+.10*${f(side)}*x)*6.2+.4;
    float saw=fract(s);float lay=smoothstep(0.,.16,saw)*(1.-saw*.55);
    c-=.052*lay;
    float cut=(.50+.62*(q.z-.62)-q.y+.16*exp(-q.x*q.x*9.)-.10)/1.18;
    COV=min(COV,smax(c,cut,.09)*.8);}`,
  hijab: ({ fold = 1 } = {}) => `{
    vec3 e=q;e.y-=clamp(q.y-.28,-1.,0.);
    float c=ell(e-vec3(0,.30,-.13),vec3(.88,.92,1.0));
    c=smin(c,ell(q-vec3(0,-1.02,.10),vec3(.70,.42,.62)),.2);
    c=smin(c,ell(q-vec3(.06,-1.62,.0),vec3(1.12,.66,.70)),.3);
    float w=q.y*4.2+q.x*${f(2.4 * fold)}+sin(q.x*3.+q.y*2.)*.7;
    float amt=smoothstep(-.55,-1.0,q.y);
    c-=.05*amt*(ridge(w*1.3)-.4);
    c-=.022*(1.-amt)*(ridge(atan(q.x,q.z+.3)*5.+q.y*2.6)-.4);
    vec2 o=(q.xy-vec2(0,-.10))/vec2(.575,.74);
    float op=(1.-length(o))*.6;
    c=smax(c,smin(op,q.z+.05,.08),.09);
    COV=min(COV,c*.85);}`,
};

const clothes = {
  crew: () => `{float c=body-.06-fold;c=smax(c,-(length((p-vec3(0,-1.10,.02))/vec3(1.,.95,1.))-.60),.05);
    float r=length(vec2(length((p-vec3(0,-1.10,.02))/vec3(1.,.95,1.))-.60,body-.05))-.055;C=min(C,smin(c,r,.03));}`,
  vee: () => `{float c=body-.06-fold;c=smax(c,-max(abs(p.x)-(p.y+2.02)*.62,-(p.z)),.06);c=smax(c,-(length(p-vec3(0,-1.05,-.2))-.62),.06);C=min(C,c);}`,
  polo: () => shirt(0.02, 0.46),
  shirt: () => shirt(0, 0.62),
  kurta: () => `{float c=body-.06-fold;c=smax(c,-(length((p-vec3(0,-1.02,-.12)))-.53),.05);
    float R=length((p.xz-vec2(0,-.19))*vec2(1.,.92))-(.47-(p.y+1.35)*.16);
    float col=smax(abs(R)-.035,abs(p.y+1.30+.10*p.z)-.14,.05);col=smax(col,.035-length(vec2(p.x,max(0.,-p.z))),.04);
    float pl=length(vec2(max(abs(p.x)-.10,0.),max(abs(body-.07)-.02,0.)))-.025;pl=smax(pl,p.y+1.36,.05);pl=smax(pl,-p.z,.05);
    c=smin(smin(c,col,.04),pl,.02);
    for(int i=0;i<3;i++)c=min(c,length(vec3(p.x,p.y+1.56+float(i)*.21,(body-.115)))-.036);
    C=min(C,c);}`,
  hood: () => `{float c=body-.10-fold*1.5;c=smax(c,-(length(p-vec3(0,-1.05,.05))-.56),.06);
    vec3 g=p-vec3(0,-1.30,-.12);g.yz*=rot(.34);float R=length(g.xz*vec2(1.,.94));float a=atan(g.x,g.z);
    float hd=length(vec2(R-.64,(g.y-.02)*.8))-(.17+.07*smoothstep(.3,2.6,abs(a)))-.02*ridge(a*2.5);
    c=smin(c,hd,.09);
    float s=min(cap(vec3(abs(p.x),p.yz),vec3(.17,-1.46,.50),vec3(.20,-1.92,.52),.03,.03),length(vec3(abs(p.x),p.yz)-vec3(.20,-1.94,.52))-.048);
    c=min(c,s);C=min(C,c);}`,
  roll: () => `{float c=body-.06-fold;float R=length((p.xz-vec2(0,-.17))*vec2(1.,.95));
    float col=smax(abs(R-.46+.10*min(0.,p.y+1.25))-.075-.018*ridge(p.y*15.),abs(p.y+1.32)-.37,.12);C=min(C,smin(c,col,.16));}`,
  blazer: () => `{${shirt(0, 0.5).slice(1, -1)}
    float j=body-.13-fold;j=smax(j,-max(abs(p.x)-.05-(p.y+2.25)*.46,-p.z),.05);j=smax(j,-(length(p-vec3(0,-1.0,-.2))-.66),.05);
    float lp=body-.235;float e=abs(p.x)-.05-(p.y+2.25)*.46;lp=smax(lp,abs(e-.13-.09*smoothstep(-1.75,-1.55,p.y))-.13-.05*smoothstep(-1.9,-1.6,p.y),.04);lp=smax(lp,-p.z,.05);lp=smax(lp,p.y+1.46,.05);
    C=min(C,min(j,lp));}`,
  saree: () => `{float c=body-.045;c=smax(c,-(length((p-vec3(0,-1.12,.06))/vec3(1.15,1.,1.))-.60),.05);
    vec2 z=p.xy-vec2(.66,-1.42);float u=dot(z,vec2(-.62,.785)),v=dot(z,vec2(.785,.62));
    float dr=body-.11-.05*(ridge(u*15.+v*.9+sin(v*2.)*.4)-.4);
    dr=smax(dr,abs(u-.02-.10*v)-.40,.09);
    C=min(C,smin(c,dr,.03));}`,
  drape: () => `{float c=body-.06-fold;c=smax(c,-(length((p-vec3(0,-1.10,.02)))-.58),.05);
    vec3 g=p-vec3(0,-1.42,-.02);g.yz*=rot(.42);float R=length(g.xz*vec2(.86,1.));float a=atan(g.x,g.z);
    float d=length(vec2(R-.62,g.y*.62))-.15-.035*ridge(g.y*13.+a*1.3);
    C=min(C,smin(c,d,.05));}`,
};
function shirt(open, w) {
  return `{float c=body-.06-fold;c=smax(c,-max(abs(p.x)-(p.y+${f(1.86 + open)})*${f(w)},-p.z),.05);c=smax(c,-(length(p-vec3(0,-1.02,-.14))-.54),.05);
    float y=p.y+1.42+.12*p.z;float R=length((p.xz-vec2(0,-.18))*vec2(1.,.94));
    float leaf=abs(R-(.50-y*.42))-.032;float pt=.20+.16*smoothstep(.1,.42,p.z);
    leaf=smax(leaf,smax(y-.17,-y-pt+.10,.03),.045);leaf=smax(leaf,-max(abs(p.x)-.06-(y+.24)*.42*step(0.,p.z),-p.z),.045);
    c=min(c,leaf);
    C=min(C,c);}`;
}

const gear = {
  round: { d: (r) => `length(e)-${f(0.215 * r)}` },
  square: { d: (r) => `box2(e,vec2(${f(0.225 * r)},${f(0.165 * r)}),.075)` },
  soft: { d: (r) => `box2(e,vec2(${f(0.23 * r)},${f(0.18 * r)}),.13)` },
  cat: { d: (r) => `box2(e-vec2(0,e.x*.26),vec2(${f(0.23 * r)},${f(0.15 * r)}),.11)` },
  aviator: { d: (r) => `box2(vec2(e.x*(1.+e.y*-.9),e.y+.03),vec2(${f(0.23 * r)},${f(0.19 * r)}),.14)` },
};
const glasses = (k, { shape = "round", r = 1, th = 0.03 }) => `{vec3 a=vec3(abs(q.x),q.yz);vec2 e=a.xy-vec2(.292,.045);
  float zc=.845-.55*a.x*a.x+.12*a.y;float d=length(vec2(${gear[shape].d(r)},(q.z-zc)*.9))-${f(th)};
  d=smin(d,cap(vec3(a.x,q.y-.09+a.x*a.x*3.,q.z),vec3(0,0,.86),vec3(.09,0,.84),${f(th * 0.85)},${f(th * 0.85)}),.03);
  vec3 hinge=vec3(${f(0.725 * k.w)},.10,.30);d=min(d,min(cap(a,vec3(${f(0.292 + 0.225 * r)},.10,.64),hinge,${f(th * 0.95)},${f(th * 0.85)}),cap(a,hinge,vec3(${f(0.79 * k.w)},.09,.0),${f(th * 0.85)},${f(th * 0.7)})));G=min(G,d);}`;
const phones = () => `{vec3 a=vec3(abs(q.x),q.yz);vec2 e=vec2(length((q.xy-vec2(0,.12))*vec2(1.,.86))-.99,q.z+.12);
  float b=smax(box2(e,vec2(.055,.13),.05),.12-q.y,.05);vec3 c=a-vec3(.91,.0,-.10);c.xy*=rot(.06);
  float u=length(c.yz*vec2(.86,1.))-.22;float cup=length(max(vec2(u,abs(c.x)-.10),0.))+min(max(u,abs(c.x)-.10),0.)-.075;
  cup=smin(cup,cap(a,vec3(.97,.12,-.12),vec3(.95,.42,-.12),.055,.055),.06);
  P=min(P,smin(b,cup,.05));}`;

const jewels = {
  stud: `J=min(J,length(a-vec3(EX,-.215,-.02))-.045);`,
  hoop: `J=min(J,length(vec2(length((a-vec3(EX+.02,-.35,-.02)).yz)-.13,a.x-EX-.02))-.022);`,
  ring: `J=min(J,length(vec2(length((a-vec3(EX+.03,-.42,-.02)).yz*vec2(1.,1.))-.19,a.x-EX-.03))-.05);`,
  jhumka: `{vec3 j=a-vec3(EX+.02,-.42,.0);float b=smax(length(j)-.115,-j.y-.03,.03);J=min(J,min(b,min(length(j-vec3(0,.17,0))-.045,length(vec2(length(j.xz)-.10,j.y+.035))-.022)));}`,
  bindi: `J=min(J,length(q-vec3(0,.225,.765))-.032);`,
  nose: `J=min(J,length(q-vec3(.112,-.20,.862))-.02);`,
};

/** Build the whole fragment shader for one look. */
export function shader(look) {
  const k = { ...defaults, ...look };
  const g = new Set([k.glass].flat().filter(Boolean));
  const hair = (k.hair ?? []).map(([n, o]) => hairParts[n](k, o)).join("\n");
  const beard = (k.beard ?? []).map(([n, o]) => hairParts[n](k, o)).join("\n");
  const cloth = clothes[k.top ?? "crew"]();
  const brow = k.brow;
  return `#version 300 es
precision highp float;precision highp int;
uniform vec2 uRes;uniform float uN;uniform sampler2D uPrev;out vec4 o;
${LIB}${face(k)}
const mat3 HR=mat3(${rotation(k).map(f).join()});
float gId,gStub=0.;bool gGreen=true;
void bust(vec3 p,out float M,out float GL){
  vec3 piv=vec3(0,-.75,-.2);vec3 q=HR*(p-piv)+piv;
  p.y-=.2;vec3 a=vec3(abs(q.x),q.yz),b=vec3(abs(p.x),p.yz);
  float F=face(q);
  float neck=cap(p,vec3(0,-.55,-.16),vec3(0,-1.7,-.26),${f(0.34 * k.neck)},${f(0.39 * k.neck)});
  float body=smin(ell(p-vec3(0,-2.45,-.24),vec3(${f(1.4 * k.build)},1.06,.62)),length(b-vec3(${f(1.42 * k.build)},-2.10,-.26))-.42,.5);
  body=smin(body,cap(b,vec3(.05,-1.2,-.34),vec3(${f(1.0 * k.build)},-1.74,-.30),.20,.26),.34);
  float bare=smin(neck,body,.16);
  float skin=smin(F,bare,.10);
  float fold=.030*(ridge(p.x*2.6*sign(p.x)+p.y*4.4+sin(p.x*3.+1.)*.9)-.6)*smoothstep(.45,1.1,b.x);
  float h=1e3,C=1e3,COV=1e3,G=1e3,P=1e3,J=1e3;
  ${hair}
  float bd=1e3;{float h=1e3;${beard}
  bd=h;}
  {float e=(a.x-.30)/.20,by=${f(0.235)}+${f(0.035 + k.arch * 0.03)}*(1.-e*e)-.012*e-.03*step(1.,e)*(e-1.);
  float w=${f(0.013 * brow)}*smoothstep(1.25,.2,e)*smoothstep(-1.25,-.7,e);
  float r=length(vec2(a.y-by,F))-w;if(q.z>.2&&abs(e)<1.3)bd=min(bd,r*.8);
  float g=(a.x-.285)/.17;float l=length(vec2(a.y-LID(a.x),F))-.0125*sqrt(max(0.,1.-g*g))*${f(k.lash)};if(q.z>.2&&abs(g)<1.)bd=min(bd,l*.8);}
  ${k.wrap ? wraps[k.wrap[0]](k.wrap[1]) : ""}
  ${cloth}
  ${k.glasses ? glasses(k, k.glasses) : ""}
  ${k.phones ? phones() : ""}
  const float EX=${f(0.775 * k.w)};
  ${(k.jewels ?? []).map((j) => jewels[j]).join("\n")}
  ${k.extra ?? ""}
  M=skin;GL=1e3;gId=0.;
  float hr=min(h,bd);
  ${g.has("hair") ? "GL=min(GL,h);hr=min(bd,h+.09);" : ""}
  ${k.stubble ? `gStub=${f(k.stubble)}*smoothstep(.10,-.14,q.y+.36-1.0*pow(max(0.,a.x-.20),1.35)-.06*exp(-pow((a.x-.12)/.10,2.)))*smoothstep(-.12,.1,q.z)*smoothstep(-1.12,-.86,q.y);` : ""}
  if(hr<M)gId=bd<=hr?1.2:1.;M=smin(M,hr,.04);
  ${g.has("wrap") ? "GL=min(GL,COV);if(COV+.085<M)gId=2.;M=min(M,COV+.085);" : "if(COV<M)gId=2.;M=min(M,COV);"}
  ${g.has("top") ? "GL=min(GL,C);" : "if(C<M)gId=2.;M=min(M,C);"}
  ${g.has("glasses") ? "GL=min(GL,G);" : "if(gGreen){if(G<M)gId=4.;M=min(M,G);}"}
  ${g.has("phones") ? "GL=min(GL,P);" : "if(P<M)gId=4.;M=min(M,P);"}
  ${g.has("jewels") ? "GL=min(GL,J);" : "if(J<M)gId=3.;M=min(M,J);"}
}
float mM(vec3 p){float m,g;bust(p,m,g);return m;}
float mG(vec3 p){float m,g;bust(p,m,g);return g;}
float mA(vec3 p){float m,g;bust(p,m,g);return min(m,g);}
#define GRAD(nm,fn) vec3 nm(vec3 p){vec2 e=vec2(1,-1)*.0016;return normalize(e.xyy*fn(p+e.xyy)+e.yyx*fn(p+e.yyx)+e.yxy*fn(p+e.yxy)+e.xxx*fn(p+e.xxx));}
GRAD(n_mM,mM) GRAD(n_mG,mG)
uint S;float rnd(){S=S*747796405u+2891336453u;uint w=((S>>((S>>28)+4u))^S)*277803737u;return float((w>>22)^w)/4294967296.;}
vec3 ball(){float z=rnd()*2.-1.,a=rnd()*6.2832,r=sqrt(1.-z*z);return vec3(r*cos(a),r*sin(a),z);}

const float WALL=-.62;
// ---- the studio: soft boxes, black flags, one green card low down
float card(vec3 d,vec3 c,vec2 s,float e){vec3 n=normalize(c);float t=dot(d,n);if(t<=.02)return 0.;vec3 h=d*length(c)/t-c;
  vec3 u=normalize(cross(abs(n.y)>.97?vec3(0,0,1):vec3(0,1,0),n)),v=cross(n,u);float b=box2(vec2(dot(h,u),dot(h,v)),s*.5,min(s.x,s.y)*.18);return smoothstep(e,-e,b);}
vec3 studio(vec3 d){
  float fl=gGreen?1.:.62; // softer flags and no green card in anything a face reflects
  float up=d.y;
  vec3 c=vec3(.97,1.,.985)*(up>0.?mix(.60,.80,up):mix(.60,.22,min(1.,-up*1.5)));
  c=mix(c,vec3(.80,.83,.815),smoothstep(.15,-.75,d.z)*.55);
  c=mix(c,vec3(.035,.045,.042),fl*.93*card(d,vec3(7.2,.6,5.2),vec2(4.6,13),1.1));
  c=mix(c,vec3(.03,.04,.038),fl*.90*card(d,vec3(-4.6,-1.4,9.),vec2(2.0,9),.8));
  c=mix(c,vec3(.05,.06,.055),fl*.85*card(d,vec3(1.5,-7.5,5.5),vec2(12,3.2),1.2));
  c+=vec3(3.0,3.05,3.0)*card(d,vec3(-6.4,6.6,6.2),vec2(6.4,4.6),.55);
  c+=vec3(2.2,2.25,2.22)*card(d,vec3(1.,10.,1.5),vec2(9,2.6),.5);
  c+=vec3(1.7,1.75,1.75)*card(d,vec3(9.6,2.4,1.6),vec2(1.1,9),.35);
  c+=vec3(1.5,1.55,1.5)*card(d,vec3(-9.5,.5,1.),vec2(1.5,10),.4);
  if(gGreen)c+=vec3(.0,.40,.17)*card(d,vec3(-2.6,-8.6,3.2),vec2(8.,3.),1.2);
  return c;}
const vec3 PEARL=vec3(.855,.888,.862);
vec3 room(vec3 p,vec3 d){ // what a ray sees once it has left the bust
  if(d.z<-.001){float t=(WALL-p.z)/d.z;if(t>0.){vec2 h=(p+d*t).xy;float far=length(h-vec2(0,-.3));vec3 w=PEARL*mix(.42,.86,smoothstep(.9,4.5,far));return mix(w,studio(d),smoothstep(3.,9.,far));}}
  return studio(d);}

float march(vec3 p,vec3 d,float far,int which){float t=0.;for(int i=0;i<150;i++){vec3 x=p+d*t;float s=which==0?mM(x):which==1?mG(x):mA(x);if(s<.0007)return t;t+=s*.78;if(t>far||x.z>2.2&&d.z>0.||x.z<WALL-.02&&d.z<0.)break;}return -1.;}
vec3 tint(float id){return id<.5?vec3(.955,.965,.955):id<1.5?vec3(${f(k.dark)},${f(k.dark * 1.03)},${f(k.dark * 1.01)}):id<2.5?vec3(${v3(k.cloth ?? [0.74, 0.76, 0.75]).slice(5, -1)}):id<3.5?vec3(.95,.97,.95):id<4.5?vec3(.10,.108,.104):vec3(.30,.31,.305);}
float rough(float id){return id<.5?.18:id<1.5?.05:id<2.5?.13:id<4.5?.02:.42;}

vec3 chrome(vec3 p,vec3 d,int bounces){
  vec3 thr=vec3(1);
  for(int i=0;i<4;i++){
    float id;{float m,g;bust(p,m,g);id=gId;}if(i==0)gGreen=id>.5&&abs(id-1.2)>.05;if(id<.5&&rnd()<gStub)id=5.;
    vec3 n=n_mM(p);
    vec3 m=normalize(n+rough(id)*ball()*rnd());if(dot(m,d)>0.)m=n;
    vec3 r=reflect(d,m);if(dot(r,n)<0.)r=reflect(r,n);
    vec3 f0=tint(id);float c=1.-max(0.,-dot(d,m));thr*=f0+(1.-f0)*c*c*c*c*c;
    vec3 s=p+n*.006;
    if(i>=bounces)return thr*room(s,r)*.75;
    float t=march(s,r,5.,0);
    if(t<0.)return thr*min(room(s,r),vec3(3.2));
    p=s+r*t;d=r;}
  return thr*.2;}

vec3 behind(vec3 p,vec3 d){ // the pearl wall, with real soft shadow
  float t=(WALL-p.z)/d.z;vec3 h=p+d*t;h.z+=.004;
  vec3 L=normalize(vec3(-4.6,6.4,8.2)+vec3(3.4,2.6,1.)*(vec3(rnd(),rnd(),rnd())*2.-1.));
  vec3 A=normalize(vec3(0,0,1)+ball()*.98);
  float s=march(h,L,3.4,2)<0.?1.:0.,a=march(h,A,1.6,2)<0.?1.:0.;
  return PEARL*(.30+.36*s+.34*a);}

vec3 glass(vec3 p,vec3 d){
  vec3 n=n_mG(p);float c=max(0.,-dot(d,n));float F=.045+.955*pow(1.-c,5.);
  vec3 r=reflect(d,n);vec3 s=p+n*.006;
  float tr=march(s,r,4.,0);vec3 top=F*(tr<0.?room(s,r)*1.25:chrome(s+r*tr,r,1));gGreen=true;
  float w=1.-F;
  vec3 q=refract(d,n,1./1.45);vec3 x=p-n*.006;float len=0.;
  for(int b=0;b<3;b++){
    float t=0.;bool metal=false;for(int i=0;i<70;i++){float m,g;bust(x+q*t,m,g);if(m<.001){metal=true;break;}if(g>-.0006)break;t+=max(.002,min(-g,m)*.85);if(t>2.4)break;}
    len+=t;x+=q*t;
    vec3 ab=exp(-(len+.22)*vec3(9.,3.,5.8));
    if(metal){return top+w*ab*chrome(x,q,1)*1.12;}
    vec3 m=n_mG(x);vec3 u=refract(q,-m,1.45);
    if(dot(u,u)>.01){vec3 e=x+m*.008;float t2=march(e,u,5.,0);if(t2>=0.)return top+w*ab*chrome(e+u*t2,u,1);
      if(u.z<0.)return top+w*ab*behind(e,u)*1.05;return top+w*ab*room(e,u);}
    q=reflect(q,-m);x-=m*.006;}
  return top+w*exp(-len*vec3(9.,3.,5.8))*.6;}

vec3 tone(vec3 c){float x=min(c.r,min(c.g,c.b));float off=x<.08?x-6.25*x*x:.04;c-=off;float pk=max(c.r,max(c.g,c.b));if(pk<.76)return c;float d=1.-.76;float np=1.-d*d/(pk+d-.76);c*=np/pk;float g=1.-1./(.15*(pk-np)+1.);return mix(c,vec3(np),g);}
void main(){
  ivec2 px=ivec2(gl_FragCoord.xy);S=uint(px.x)*1973u+uint(px.y)*9277u+uint(uN)*26699u+1u;rnd();rnd();
  vec2 j=vec2(rnd()+rnd(),rnd()+rnd())-1.;
  vec2 uv=((gl_FragCoord.xy+j*.75)/uRes*2.-1.)*${f(k.zoom ?? 1.84)}+vec2(${f(k.x ?? 0)},${f(-0.12 + (k.y ?? 0))});
  vec3 ro=vec3(uv*.35+vec2(0,-.0),13.),tg=vec3(uv,0.);vec3 d=normalize(tg-ro);
  ro+=d*((1.75-ro.z)/d.z);
  float tm=march(ro,d,4.5,2);vec3 c;
  float w=0.;if(tm<0.){c=behind(ro,d);w=1.;}
  else{vec3 p=ro+d*tm;float m,g;bust(p,m,g);c=g<m?glass(p,d):chrome(p,d,3);}
  c=min(c,vec3(5.));
  o=vec4(w>.5?c:tone(c),w)+texelFetch(uPrev,px,0);
}`;
}

function rotation({ yaw, pitch, roll }) {
  const [y, x, z] = [yaw, pitch, roll].map((d) => (d * Math.PI) / 180);
  const m = (A, B) => A.map((r, i) => B[0].map((_, j) => r.reduce((s, _, n) => s + A[i][n] * B[n][j], 0)));
  const c = Math.cos, s = Math.sin;
  const R = m([[c(z), -s(z), 0], [s(z), c(z), 0], [0, 0, 1]], m([[c(y), 0, s(y)], [0, 1, 0], [-s(y), 0, c(y)]], [[1, 0, 0], [0, c(x), -s(x)], [0, s(x), c(x)]]));
  return R.flat(); // GLSL is column major, so this is already the inverse
}
