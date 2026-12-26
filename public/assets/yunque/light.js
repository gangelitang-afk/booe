// All passes share scroll space, with y increasing downwards.
export const common = `#version 300 es
precision highp float;
uniform sampler2D haze, farRock, midRock, nearRock;
uniform vec3 hour, eye;
uniform vec2 viewport, orb;
uniform vec4 strikes[5];
uniform float time, drift, portrait;
vec3 tint(vec3 a,vec3 b,vec3 c){return a*hour.x+b*hour.y+c*hour.z;}
vec2 sun(){return orb+vec2(-.048+portrait*.031-eye.x*.13,.303+portrait*.024+hour.z*.005+hour.y*.04-eye.y*.13);}
vec2 world(vec2 uv){return (uv-.5)*viewport/eye.z+vec2(0,.5);}
vec2 screen(vec2 p){return (p-vec2(0,.5))/viewport*eye.z+.5;}
vec4 project(vec2 p){return vec4(screen(p)*vec2(2.,-2.)+vec2(-1,1),0,1);}
float grain(vec2 p){return fract(52.982*fract(dot(p,vec2(.06711056,.00583715))))-.5;}
vec3 gilt(){return tint(vec3(1.,.72,.34),vec3(1.,.53,.29),vec3(.60,.86,1.));}
vec3 shade(){return tint(vec3(.016,.077,.12),vec3(.064,.042,.117),vec3(.01,.038,.102));}
vec3 finish(vec3 col,vec2 uv,vec2 pixel){
  vec2 q=uv-.5;
  return col*(1.-.48*dot(q,q)-.36*smoothstep(.8,1.06,uv.y))+grain(pixel)*.038;
}
`;
export const skyVertex = `
out vec2 uv;
void main(){
  uv=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
  gl_Position=vec4(uv*vec2(2,-2)+vec2(-1,1),0,1);
}`;
export const skyFragment = `
in vec2 uv;
out vec4 color;
float cloud(vec2 p){
  return texture(haze,p).g*.72+texture(haze,p*2.17).r*.28;
}
void main(){
  vec2 p=world(uv);
  vec2 s=p-sun();
  float d=length(s);
  float r=mix(.102,.072,portrait);
  float glow=exp(-d*3.45);
  vec3 zenith=tint(vec3(.003,.080,.162),vec3(.138,.091,.21),vec3(.012,.036,.098));
  vec3 middle=tint(vec3(.225,.54,.57),vec3(.72,.30,.33),vec3(.08,.235,.383));
  vec3 light=tint(vec3(1.09,.761,.504),vec3(1.18,.58,.315),vec3(.36,.63,.78));
  vec3 fog=tint(vec3(.955,.80,.59),vec3(.94,.48,.37),vec3(.20,.44,.634));
  vec3 sky=mix(zenith,middle,smoothstep(-.04,.39,p.y-orb.y*.38));
  sky=mix(sky,light,clamp(.67*smoothstep(.14,.47,p.y)+glow*.71,0.,1.));
  vec2 q=p+eye.xy*.18;
  float mist=cloud(q*vec2(.62,1.23)-vec2(.004*drift,0));
  float silk=cloud(q*vec2(.36,2.5)+mist*.09-vec2(drift*.002,0));
  float dust=smoothstep(.48,.79,mist*.5+silk*.5);
  sky+=dust*(.23+.69*glow)*gilt()*(1.-hour.z*.65);
  sky+=vec3(.09,.06,.035)*(silk-.48);
  sky+=gilt()*exp(-abs(d-r)*13.)*.19;
  if(hour.z>.001){
    // A rift of starlight, fixed behind the passing cloud deck.
    vec2 field=p+eye.xy*.08;
    float across=field.y-.135+field.x*.28+.048*sin(field.x*5.);
    vec3 nebula=texture(haze,field*vec2(.9,1.4)).rgb;
    float river=exp(-abs(across+.1*(nebula.r-.5))*13.);
    float dustLane=smoothstep(.37,.8,nebula.g+.36*(nebula.b-.5))*river;
    vec2 tile=field*108.;
    vec2 cell=floor(tile);
    vec2 center=vec2(grain(cell),grain(cell.yx+12.))*.81;
    float distanceToStar=length(fract(tile)-.5-center);
    float stars=step(.438-river*.16,grain(cell+55.))*exp(-distanceToStar*18.);
    sky+=hour.z*(vec3(.36,.34,.56)*dustLane+stars*(.82+river*.58))*(1.-smoothstep(.21,.39,p.y));
  }
  // Double filament around the disc, translucent veils passing in front.
  float aa=fwidth(d);
  float rim=abs(d-r*1.18);
  sky+=gilt()*(1.-smoothstep(.00012,.00012+aa,rim))*.54;
  float disc=1.-smoothstep(r-aa,r+aa,d);
  vec3 sunCol=mix(vec3(1.34,1.11,.85),vec3(.925,1.,1.09),hour.z);
  float maria=cloud(s*vec2(1.4,1.47)+.38);
  sunCol-=hour.z*(smoothstep(.41,.68,maria)*.21+.09*min(1.,d/r));
  sky=mix(sky,sunCol-(mist-.4)*(.18+hour.z*.24),disc);
  float ribbon=cloud(vec2(q.x*.33-drift*.003,q.y*6.2+mist*.19));
  sky=mix(sky,light,smoothstep(.53,.75,ribbon)*smoothstep(.13,.38,q.y)*.76);
  float shine=exp(-abs(s.x)*5.);
  // Independent depth planes, each with its own advected bank of vapour.
  vec3 teal=tint(vec3(.053,.29,.32),vec3(.294,.146,.24),vec3(.047,.18,.302));
  for(int i=0;i<3;i++){
    float k=float(i);
    vec2 rock=p+eye.xy*(.26+.24*k);
    rock.x+=portrait*(i==2?.17:(i==1?-.158:.03));
    rock.x=mix(rock.x,sign(rock.x)*(.81+.165*tanh((abs(rock.x)-.81)*6.)),step(.81,abs(rock.x)));
    vec2 st=vec2(rock.x*.5+.5,rock.y/.72);
    vec4 m=i==0?texture(farRock,st):i==1?texture(midRock,st):texture(nearRock,st);
    float n=cloud(rock*vec2(.63,2.45)+vec2(-drift*(.004+k*.003),k*.63));
    float wisps=cloud(rock*vec2(.43,5.5)+vec2(-drift*.005,k)+n*.21);
    float sea=rock.y+(n-.5)*.225+(wisps-.5)*.135;
    float bank=smoothstep(.335+.073*k,.528+.071*k,sea);
    float pigment=m.g;
    vec3 stone=mix(teal,shade(),k*.48);
    stone+=teal*(pigment-.21)*(.47+.54*k);
    stone+=smoothstep(.42,.89,pigment)*gilt()*.83;
    stone+=smoothstep(.18,.55,m.r-m.g)*vec3(1.5,.74,.22);
    float air=clamp(.62-.302*k+bank*.79+shine*(.28-.105*k),0.,1.);
    vec3 steam=mix(teal*1.65,fog,clamp(.44+.67*shine+.28*(n-.5)-.119*k,0.,1.));
    steam+=gilt()*(.23*shine+max(0.,wisps-.49)*.42);
    sky=mix(sky,mix(stone,steam,air),m.a);
    sky=mix(sky,steam,bank*.66);
  }
  float beam=cloud(vec2(s.x/max(.155,s.y+.15)*.31-drift*.002,.4));
  sky+=glow*gilt()*(.06+smoothstep(.1,.39,s.y)*.62*beam*beam);
  sky*=1.-.32*(1.-smoothstep(.0,.38,uv.x))*smoothstep(.06,.18,uv.y)*(1.-smoothstep(.28,.52,uv.y));
  color=vec4(finish(sky,uv,gl_FragCoord.xy),1.);
}`;

// A grid in perspective, with a curved depth distribution. Forward and
// lateral waves shear the weave. Each gust has a damped travelling front.
export const seaVertex = `
layout(location=0) in vec2 grid;
out vec3 loom;
out vec2 pos;
out float pulse;
void main(){
  float z=grid.y;
  float x=world(vec2(grid.x,.5)).x;
  float a=x+eye.x*(.78+z*.64);
  float t=drift*.19;
  float u=a*1.6+z*.47;
  float swell=sin(6.2*u+z*8.-t)+.68*sin(7.*a-z*14.+.75*t);
  float bend=sin(a*4.+z*17.+t*.5);
  float phi=z*32.+a*5.+swell*1.29-t;
  float h=.049*swell+.061*sin(phi)+.029*bend;
  vec2 weave=vec2(a*.62+z*.22-.015*drift,z*.56+.022*swell);
  vec3 tex=textureLod(haze,weave,1.).rgb-.5;
  h+=tex.r*.084+tex.g*.023;
  h*=.24+z*.79;
  float y=.545+.78*z*z+.098*z-h-eye.y*(.78+z*.45);
  float energy=0.;
  for(int i=0;i<5;i++){
    vec4 tap=strikes[i];
    float age=time-tap.z;
    vec2 delta=(vec2(x,y)-tap.xy)*vec2(1.,1.32);
    float radius=length(delta);
    float front=radius-age*.265;
    float power=tap.w*exp(-front*front*116.-age*.82);
    y+=power*.047*sin(front*42.);
    energy+=power*(.5+.62*cos(front*71.));
  }
  pos=vec2(x,y);
  pulse=energy;
  loom=vec3(a,z,h);
  gl_Position=project(pos);
}`;
export const seaFragment = `
in vec3 loom;
in vec2 pos;
in float pulse;
out vec4 color;
void main(){
  float a=loom.x,z=loom.y,t=drift;
  vec2 st=vec2(a*.49-t*.009,z*.54);
  vec3 silk=texture(haze,st).rgb-.5;
  vec3 fine=texture(haze,st*vec2(2.6,6.)+silk.r*.053).rgb-.5;
  float fold=sin(z*31.+a*6.+silk.r*6.-t*.22);
  float w=z+silk.b*.057+.011*fold+.001*fine.r;
  float slope=abs(dFdy(z))/max(.00001,length(dFdy(pos)));
  float crest=smoothstep(.97,4.7,slope);
  float path=exp(-abs(a+.05-orb.x-.17*sin(z*14.)*z-.14*z)*mix(16.,4.,z));
  vec3 ink=shade();
  vec3 jade=tint(vec3(.022,.42,.439),vec3(.49,.165,.253),vec3(.044,.234,.436));
  vec3 gold=gilt();
  vec3 mist=tint(vec3(.68,.73,.628),vec3(.79,.42,.353),vec3(.187,.43,.60));
  float body=.21+silk.g*1.15+.17*fold+fine.r*.35+loom.z*2.4;
  vec3 paint=mix(ink,jade,clamp(body+crest*.4,0.,1.));
  float luminous=clamp(path*.72+crest*.37+silk.b*.4,0.,1.);
  paint+=jade*.34*luminous;
  // Fine gold wire, with an analytic pixel footprint near the horizon.
  float thread=w*201.;
  float aa=max(fwidth(thread),.001);
  float wire=(1.-smoothstep(.021,.021+aa*.65,abs(fract(thread)-.5)))*min(1.,.32/aa);
  float seam=abs(fract(w*8.4+.16+silk.g*.46)-.5);
  float vein=exp(-seam*14.);
  float leaf=pow(max(0.,.52+silk.g*.99+fine.r*.65),3.);
  float spark=grain(gl_FragCoord.xy);
  float foil=texture(haze,st*vec2(4.,9.)+fine.b*.16).g;
  float fire=smoothstep(.54,1.16,crest*.56+leaf*.48+vein*.51+foil*.32+path*.42);
  float braid=exp(-seam*125.)+exp(-abs(seam-.026)*160.)*.52;
  float light=(.052+wire*.78)*(crest*.64+.24+leaf*.5);
  light+=vein*(.19+wire*.85+leaf*.55)+crest*leaf*.47;
  light*=.23+luminous*.91+leaf*.36;
  light+=fire*(.39+wire*.95+spark*.51+smoothstep(.55,.73,foil)*.82);
  light+=braid*(.45+path*.63+spark*.51);
  light+=pulse*(.24+wire+leaf*.48);
  light*=1.+spark*.86;
  paint+=gold*light*vec3(1.,.91,.82);
  float depth=exp(-z*5.);
  paint=mix(paint,mist+gold*(path*.4+(silk.r+fine.g*.5)*.32),depth*.99);
  paint+=gold*path*exp(-z*3.5)*(.46+spark*.3);
  color=vec4(finish(paint,screen(pos),gl_FragCoord.xy),smoothstep(0.,.078,z));
}`;
