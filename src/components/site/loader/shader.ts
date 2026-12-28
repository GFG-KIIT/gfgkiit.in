/**
 * The mark as liquid metal. Units are the logo's own (602 x 306), centred on the mark, y up.
 * Every part is a flat outline blown up to its own half width in depth, melted into its neighbours, so the silhouette is exactly the logo's.
 */
export const VERT = `#version 300 es
in vec2 a;void main(){gl_Position=vec4(a,0.,1.);}`;

export const FRAG = `#version 300 es
precision highp float;
uniform vec2 uC;      // centre of the mark, px from bottom left
uniform float uS;     // px per unit
uniform float uSheet; // radius of the pearl falloff, px
uniform vec3 uL,uR;   // how far each side has run: up the arc, down the arc, along the bar
uniform vec4 uD;      // falling drop: y, radius, stretch, tail
uniform vec4 uB[10];  // loose blobs: x, y, radius
uniform vec4 uM;      // melt, thickness, wave size, wave phase
uniform vec3 uW;      // ripple: seconds since impact, strength, shadow
uniform vec2 uO;      // opening: radius px, metal opacity
out vec4 o;
const float P=3.14159265,A=26.5,H=24.;
float smin(float a,float b,float k){float h=max(k-abs(a-b),0.)/k;return min(a,b)-h*h*k*.25;}
float smax(float a,float b,float k){return -smin(-a,-b,k);}

vec3 gE,gH; float gB[10]; vec2 gD;
float ring(vec2 q,vec3 r,out float w){
  float l=length(q),f=atan(q.y,-q.x);
  w=A*uM.y+uM.z*sin(abs(f)*7.-uM.w);
  if(r.x<=0.)return 1e3;
  float g=abs(mod(f-(r.x-r.y)*.5+P,2.*P)-P)-(r.x+r.y)*.5;
  return smax(abs(l-126.)-w,g*min(l,126.),32.);
}
// Everything that depends on x and y alone. Depth is then cheap to search.
void flat2(vec2 p){
  gE.x=ring(vec2(-p.x-150.5,p.y),uL,gH.x);
  gE.y=ring(vec2(p.x-150.5,p.y),uR,gH.y);
  gH.z=H*uM.y+uM.z*sin(abs(p.x)*.055-uM.w);
  vec2 b=abs(vec2(p.x-(uR.z-uL.z)*.5,p.y+9.));
  gE.z=uR.z<=0.?1e3:smax(b.y-gH.z,b.x-(uR.z+uL.z)*.5,30.);
  for(int i=0;i<10;i++){vec2 d=p-uB[i].xy;gB[i]=dot(d,d);}
  gD=vec2(p.x,p.y-uD.x);
}
float puff(float d,float h,float z){return length(vec2(max(d+h,0.),z))-h;}
float field(float z){
  float k=uM.x;
  float d=smin(puff(gE.x,gH.x,z),puff(gE.y,gH.y,z),k);
  d=smin(d,puff(gE.z,gH.z,z),k);
  for(int i=0;i<10;i++)if(uB[i].z>0.)d=smin(d,sqrt(gB[i]+z*z)-uB[i].z,k);
  if(uD.y>0.){
    float s=uD.z,v=1./sqrt(s);
    float e=(length(vec3(gD.x/v,gD.y/s,z/v))-uD.y)*min(s,v);
    if(uD.w>0.)e=smin(e,length(vec3(gD-vec2(0.,uD.y*s*.95+uD.w*.5),z))-uD.y*.34,uD.w);
    d=smin(d,e,k);
  }
  return d;
}

float card(vec3 p,vec3 r,vec3 c,vec2 s,float soft){
  vec3 n=normalize(-c);float q=dot(r,n);
  if(q>-.001)return 0.;
  float t=dot(c-p,n)/q;if(t<0.)return 0.;
  vec3 x=normalize(cross(vec3(0,1,.001),n)),y=cross(n,x),h=p+r*t-c;
  vec2 e=abs(vec2(dot(h,x),dot(h,y)))-s;
  return smoothstep(soft,-soft,e.x)*smoothstep(soft,-soft,e.y);
}
// A studio built only to be reflected. White cards, black flags, one green card low down.
vec3 studio(vec3 p,vec3 r){
  float e=dot(r,vec3(-.27,.96,.05));
  float up=.012+2.1*pow(max(e,0.),1.9),low=mix(.95,.012,smoothstep(.02,-.6,e))+.03*smoothstep(-.6,-1.,e);
  vec3 c=vec3(.95,1.,.975)*mix(low,up,smoothstep(-.012,.012,e));
  c=mix(c,vec3(.26,.34,.30),smoothstep(-.4,-.95,r.z));
  c*=1.-.94*card(p,r,vec3(6.4,0.,8.),vec2(2.1,5.),.25);
  c*=1.-.94*card(p,r,vec3(-5.5,-1.,9.),vec2(1.1,4.5),.2);
  c+=vec3(4.4,4.5,4.4)*card(p,r,vec3(-1.,9.,3.),vec2(5.5,1.5),.25);
  c+=vec3(2.6)*card(p,r,vec3(-9.,2.,4.),vec2(.9,5.),.2);
  c+=vec3(2.2)*card(p,r,vec3(9.,1.,5.),vec2(.45,4.5),.15);
  c+=vec3(3.2)*card(p,r,vec3(3.,4.,10.),vec2(2.8,.35),.12);
  c=mix(c,vec3(.006,.062,.022)*(1.+1.5*smoothstep(-.2,-.75,r.y)),.92*card(p,r,vec3(-2.6,-7.,4.),vec2(5.,1.4),1.5));
  return c;
}
vec3 film(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}

void main(){
  vec2 f=gl_FragCoord.xy,p=(f-uC)/uS;
  float px=1./uS,rho=length(f-uC);
  // the sheet
  vec2 q=p+vec2(0.,9.);float l=length(q)+1e-3,wave=0.;
  if(uW.y>0.){
    float fr=l-uW.x*950.;
    wave=uW.y*sin(fr*.085)*exp(-fr*fr/9000.)/(1.+l*.004);
    wave+=uW.y*.5*sin((l-uW.x*520.)*.13)*exp(-pow(l-uW.x*520.,2.)/3600.)/(1.+l*.004);
  }
  vec3 sheet=mix(vec3(1.),vec3(.925,.949,.937),min(rho/uSheet,1.));
  float lit=wave*(.55+.45*q.y/l);
  sheet+=lit*vec3(.17,.14,.155)-abs(wave)*vec3(.075,.040,.058);
  float open=1.;
  if(uO.x>0.){
    float a=atan(p.y,p.x),e=rho-uO.x*(1.+.022*sin(a*3.+1.)+.012*sin(a*5.-uO.x*.004));
    // The white is a pane of glass: where it opens you see its thick green edge.
    float w=uS*46.,edge=smoothstep(0.,1.,1.+e/w)*step(e,0.),line=.6*exp(-pow((e+w*.9)/(w*.12),2.));
    open=smoothstep(-uS*1.5,uS*1.5,e);
    vec3 glass=mix(vec3(.55,.76,.64),vec3(.93,.98,.95),smoothstep(-.75,-.1,e/w));
    sheet=mix(glass,sheet,open);
    sheet=mix(sheet,vec3(1.),max(line,exp(-pow(e/(w*.1),2.))));
    open=max(open,max(edge*.75,line*.9));
  }
  vec4 c=vec4(clamp(sheet,0.,1.)*open,open);

  flat2(p);
  float d=field(0.),cov=smoothstep(.75,-.75,d/px)*uO.y;

  // what the metal does to the light on the sheet
  vec2 far=abs(p+vec2(0.,40.));
  if(uW.z>0.&&d>-px&&far.x<430.&&far.y<330.){
    float k=smoothstep(430.,330.,far.x)*smoothstep(330.,240.,far.y)*uW.z*uO.y;
    flat2(p+vec2(-9.,46.));
    float s=max(field(0.)+22.,0.),sh=k*exp(-s*s/1500.);
    flat2(p+vec2(-3.,13.));
    s=max(field(0.)+10.,0.);
    sh+=k*exp(-s*s/150.);
    c=vec4(vec3(.05,.13,.085)*sh+c.rgb*(1.-sh),sh+c.a*(1.-sh));
    flat2(p);
  }

  vec3 n=vec3(0.,0.,1.);float z=0.;
  if(d<2.*px){
    float b=90.;
    for(int i=0;i<13;i++){float m=(z+b)*.5;if(field(m)<0.)z=m;else b=m;}
    const float e=.6;
    float f0=field(z);
    n.z=(field(z+e)-field(z-e))*.5;
    flat2(p+vec2(e,0.));n.x=field(z)-f0;
    flat2(p+vec2(0.,e));n.y=field(z)-f0;
    n=normalize(n);
    n=normalize(n+vec3(wave*.10*q/l,0.));
  }
  vec3 nx=clamp(dFdx(n),-.2,.2),ny=clamp(dFdy(n),-.2,.2);
  if(cov>0.){
    vec3 v=normalize(vec3(p*.00055,-1.)),r=reflect(v,n),at=vec3(p,z)/160.;
    // Reflections bend sharply, so each pixel looks four ways.
    vec3 m=vec3(0.);
    for(int i=0;i<4;i++){
      vec2 j=i==0?vec2(.125,.375):i==1?vec2(-.375,.125):i==2?vec2(.375,-.125):vec2(-.125,-.375);
      m+=film(studio(at,reflect(v,normalize(n+nx*j.x+ny*j.y))));
    }
    m*=.25;
    // metal seeing metal
    float occ=1.;
    for(int i=1;i<4;i++){float t=float(i)*13.;vec3 h=vec3(p,z)+r*t;flat2(h.xy);occ=min(occ,smoothstep(-6.,t*.5,field(h.z)));}
    m=mix(film(studio(at,normalize(reflect(r,vec3(-n.xy,n.z))))*.35),m,occ);
    float g=1.-max(n.z,0.);
    m*=mix(vec3(.965,.985,.97),vec3(.60,.86,.70),smoothstep(.45,1.,g));
    m=pow(m,vec3(1./2.2));
    c=vec4(m*cov+c.rgb*(1.-cov),cov+c.a*(1.-cov));
  }
  float dz=(fract(sin(dot(f,vec2(12.9898,78.233)))*43758.5453)-.5)/255.;
  o=vec4(c.rgb+dz*c.a,c.a);
}`;
