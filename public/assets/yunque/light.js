// All passes share scroll space, with y increasing downwards.
export const common = `#version 300 es
precision highp float;
uniform sampler2D haze, farRock, midRock, nearRock, pavilion;
uniform vec3 hour, eye;
uniform vec2 viewport, orb, towerBase;
uniform float chime;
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
  return col*(1.-.48*dot(q,q)-.36*smoothstep(.8,1.06,uv.y))+grain(pixel)*.022;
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
uniform vec4 meteor;
uniform float starlight;
out vec4 color;
float cloud(vec2 p){
  return texture(haze,p).g*.72+texture(haze,p*2.17).r*.28;
}
void main(){
  vec2 p=world(uv);
  vec2 source=sun();
  vec2 s=p-source;
  float d=length(s);
  float r=mix(.102,.072,portrait);
  float glow=exp(-d*3.45);
  vec3 zenith=tint(vec3(.003,.080,.162),vec3(.138,.091,.21),vec3(.012,.036,.098));
  vec3 middle=tint(vec3(.225,.54,.57),vec3(.72,.30,.33),vec3(.08,.235,.383));
  vec3 light=tint(vec3(1.04,.726,.474),vec3(1.18,.58,.315),vec3(.36,.63,.78));
  vec3 fog=tint(vec3(.941,.78,.565),vec3(.94,.48,.37),vec3(.20,.44,.634));
  vec3 sky=mix(zenith,middle,smoothstep(-.04,.39,p.y-orb.y*.38));
  sky=mix(sky,light,clamp(.67*smoothstep(.14,.47,p.y)+glow*.71,0.,1.));
  vec2 q=p+eye.xy*.18;
  float mist=cloud(q*vec2(.62,1.23)-vec2(.004*drift,0));
  float silk=cloud(q*vec2(.36,2.5)+mist*.09-vec2(drift*.002,0));
  float dust=smoothstep(.48,.79,mist*.5+silk*.5);
  sky+=dust*(.23+.69*glow)*gilt()*(1.-hour.z*.65);
  sky+=vec3(.09,.06,.035)*(silk-.48);

  float echo=0.;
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
    float phase=center.y*87.+starlight*(1.26+center.x*1.4);
    float breath=1.+(.14+.19*center.y)*sin(phase);
    float stars=step(.438-river*.16,grain(cell+55.))*exp(-distanceToStar*18.)*breath;
    sky+=hour.z*(vec3(.36,.34,.56)*dustLane+stars*(.82+river*.58))*(1.-smoothstep(.21,.39,p.y));
    if(meteor.w>0.){
      vec2 delta=field-meteor.xy;
      vec2 trail=vec2(dot(delta,vec2(.942,-.334)),dot(delta,vec2(.334,.942)));
      float tail=1.-smoothstep(0.,meteor.z,trail.x);
      float pixel=max(fwidth(trail.y),.00055);
      float width=max(pixel,.00105);
      float line=exp(-abs(trail.y)*2.6/width)*tail*min(1.,.00105/pixel);
      float head=exp(-length(delta)*620.);
      sky+=vec3(.59,.82,1.)*meteor.w*(head*.64+line*.56*smoothstep(-width,0.,trail.x))*(1.-dust*.72);
      echo=meteor.w*exp(-delta.x*delta.x*36.-abs(field.y-.441)*9.);
    }
  }
  // Approximate forward scattering through two depths of moving vapour.
  // Only the luminous disc has a boundary. The aureole decays continuously.
  float aa=max(fwidth(d)*.78,.0003);
  float disc=1.-smoothstep(r-aa,r+aa,d);
  float radial=d/r;
  float ribbon=cloud(vec2(q.x*.33-drift*.004,q.y*5.8+mist*.19));
  float veil=smoothstep(.49,.76,ribbon*.78+silk*.22)*smoothstep(.095,.35,q.y);
  float transmission=exp(-1.46*veil-.82*dust);
  float corona=exp(-max(0.,radial-1.)*3.7);
  float bloom=exp(-radial*radial*.33);
  vec3 scatter=tint(vec3(1.,.74,.38),vec3(1.,.41,.23),vec3(.41,.72,1.));
  sky+=scatter*(.139*corona+.196*bloom)*(.39+.61*transmission);
  vec3 sunCol=tint(vec3(1.14,1.045,.795),vec3(1.22,.985,.676),vec3(.967,1.02,1.11));
  if(hour.z>0.) sunCol-=hour.z*smoothstep(.39,.72,cloud(s*vec2(1.4,1.47)+.38))*.165;
  sunCol-=min(1.,radial*radial)*vec3(.028,.046,.103);
  sky=mix(sky,sunCol-(mist-.45)*.15,disc);
  sky=mix(sky,light+scatter*.086*glow,veil*.76);
  // Project gaps in the lower cloud deck along the light direction.
  float angle=s.x/max(.065,s.y+.049);
  float gap=cloud(vec2(angle*.24-drift*.007+source.x*.38,.413));
  float aperture=cloud(vec2(source.x*.62+angle*.051-drift*.004,.28));
  float rays=smoothstep(.36,.69,gap+(aperture-.5)*.34)*smoothstep(.035,.152,s.y)
    *exp(-abs(s.x)*3.9)*(.56+.44*transmission);
  float shine=exp(-abs(s.x)*5.);
  sky+=scatter*rays*.24;
  // A gust curls the mist and lifts the bank along a travelling front.
  vec2 curl=vec2(0.);
  for(int j=0;j<5;j++){
    vec4 tap=strikes[j];
    float age=time-tap.z;
    if(tap.w==0. || age>3.6) continue;
    vec2 delta=p-tap.xy;
    float front=length(delta)-age*.225;
    float lift=tap.w*exp(-front*front*82.-age*.93)*smoothstep(0.,.3,age);
    curl+=lift*(vec2(-delta.y,delta.x)*.21+vec2(.018,.058)*cos(front*26.));
  }
  // Independent depth planes, each with its own advected bank of vapour.
  vec3 teal=tint(vec3(.053,.29,.32),vec3(.294,.146,.24),vec3(.047,.18,.302));
  vec3 mineral=tint(vec3(.12,.399,.405),vec3(.49,.204,.24),vec3(.103,.28,.46));
  vec3 malachite=tint(vec3(.27,.50,.39),vec3(.72,.32,.24),vec3(.23,.44,.52));
  for(int i=0;i<3;i++){
    float k=float(i);
    vec2 rock=p+eye.xy*(.26+.24*k);
    rock.x+=portrait*(i==2?.17:(i==1?-.158:.03));
    rock.x=mix(rock.x,sign(rock.x)*(.81+.165*tanh((abs(rock.x)-.81)*6.)),step(.81,abs(rock.x)));
    vec2 st=vec2(rock.x*.5+.5,rock.y/.72);
    vec4 m=i==0?texture(farRock,st):i==1?texture(midRock,st):texture(nearRock,st);
    vec2 airPos=rock+curl*(.68+.29*k);
    float n=cloud(airPos*vec2(.63,2.45)+vec2(-drift*(.004+k*.003),k*.63));
    float wisps=cloud(airPos*vec2(.43,5.5)+vec2(-drift*.005,k)+n*.21);
    float sea=airPos.y+(n-.5)*.225+(wisps-.5)*.135;
    float bank=smoothstep(.335+.073*k,.528+.071*k,sea);
    float pigment=m.g;
    vec3 stone=mix(shade(),mineral,smoothstep(.05,.7,pigment)*.77);
    stone=mix(stone,malachite,smoothstep(.36,.74,pigment)*.52);
    stone+=smoothstep(.51,.82,pigment)*scatter*.32;
    if(i==2){
      vec2 tower=(p-towerBase)*1760.;
      vec2 tile=(tower+vec2(76.,201.))/vec2(152.,208.);
      vec2 dx=dFdx(tile),dy=dFdy(tile);
      float level=clamp(floor(-tower.y/27.),0.,4.);
      float rise=smoothstep(0.,.32,chime-level*.275)*(1.-smoothstep(2.3,4.9,chime));
      float wing=tower.x/(1.-.108*level);
      float floorY=tower.y+level*27.;
      if(rise>0. && abs(tower.x)<215. && abs(tower.y+68.)<155.){
        // Each band follows the eave above its windows, from the ground up.
        float fy=floorY+11.;
        float halo=exp(-abs(fy)*.092-wing*wing*.00032);
        float swirl=sin(tower.x*.038-chime*3.1+level*.85);
        float ribbon=exp(-abs(fy+swirl*7.)*.21);
        float wings=smoothstep(24.,72.,abs(wing))*(1.-smoothstep(76.,202.,abs(wing)));
        sky+=vec3(1.,.62,.19)*rise*(halo*.88+wings*ribbon*(.18+.09*swirl));
      }
      if(abs(tower.x)<76. && tower.y<7. && tower.y> -201.){
        vec4 timber=textureGrad(pavilion,tile,dx,dy);
        float candle=.95+.046*sin(2.9*time+level*3.7)+.031*sin(5.3*time+floor(wing*.13));
        vec3 lamp=tint(vec3(1.09,.605,.24),vec3(1.48,.833,.304),vec3(1.65,.91,.38));
        float lantern=smoothstep(.034,.57,timber.r-timber.g);
        float bounce=exp(-abs(floorY+14.)*.118)*(1.-smoothstep(33.,54.,abs(wing)));
        float rim=smoothstep(.18,.63,timber.g)*(.58-.36*sign(rock.x-source.x)*wing/68.);
        vec3 wood=shade()*.6+scatter*rim+lamp*candle*(lantern*.89+.24*bounce);
        wood+=rise*vec3(1.22,.8,.32)*(lantern*1.42+bounce*.55+rim*.49);
        stone=mix(stone,wood,timber.a);
        m.a+=timber.a*(1.-m.a);
      }
    }
    float air=clamp(.62-.302*k+bank*.88+shine*(.28-.105*k),0.,1.);
    vec3 steam=mix(teal*1.65,fog,clamp(.44+.67*shine+.28*(n-.5)-.119*k,0.,1.));
    steam+=gilt()*(.155*shine+max(0.,wisps-.49)*.42);
    if(i==0) steam+=vec3(.016,.037,.056)*echo;
    sky=mix(sky,mix(stone,steam,air),m.a);
    float gauze=smoothstep(.42,.6,sea)*smoothstep(.36,.68,wisps);
    sky=mix(sky,steam,bank*.64+gauze*.13);
    sky+=scatter*rays*(.115-.032*k)*(.53+.56*wisps);
    if(i==2 && chime>0.){
      // Diffuse light travels further along the bank than through solid rock.
      vec2 foot=p-towerBase;
      float spread=smoothstep(0.,1.65,chime);
      vec2 offset=vec2(foot.x,foot.y-.142+(n-.5)*.072)*vec2(6.4,13.)/(.64+.36*spread);
      float warmth=exp(-dot(offset,offset))*smoothstep(.0,.072,foot.y);
      warmth*=spread*(1.-smoothstep(2.1,5.85,chime))*(.28+.72*wisps);
      sky+=vec3(.45,.239,.062)*warmth*mix(1.,.1+.7*bank+.45*gauze,m.a);
    }
  }
  sky+=glow*gilt()*.043;
  // Keep hue and separation in the hottest column of mist.
  vec3 excess=max(vec3(0.),sky-.89);
  sky=sky-excess+excess/(1.+excess*6.);
  sky*=1.-.32*(1.-smoothstep(.0,.38,uv.x))*smoothstep(.06,.18,uv.y)*(1.-smoothstep(.28,.52,uv.y));
  color=vec4(finish(sky,uv,gl_FragCoord.xy),1.);
}`;

// A grid in perspective, with a curved depth distribution. Forward and
// lateral waves shear the weave. Each gust has a damped travelling front.
export const seaVertex = `
layout(location=0) in vec2 grid;
out vec3 loom;
out vec2 gradient;
out vec2 pos;
out float pulse;
void main(){
  // Extend the last rows beyond the viewport at maximum upward pan.
  float z=grid.y+max(0.,grid.y-.91)*1.6;
  float x=world(vec2(grid.x,.5)).x;
  float a=x+eye.x*(.78+z*.64);
  float t=drift*.19;
  float u=a*1.6+z*.47;
  float phaseA=6.2*u+z*8.-t, phaseB=7.*a-z*14.+.75*t, phaseC=a*4.+z*17.+t*.5;
  float swell=sin(phaseA)+.68*sin(phaseB);
  float bend=sin(phaseC);
  float phi=z*32.+a*5.+swell*1.29-t;
  float h=.049*swell+.061*sin(phi)+.029*bend;
  vec2 weave=vec2(a*.62+z*.22-.015*drift,z*.56+.022*swell);
  vec3 tex=textureLod(haze,weave,2.).rgb-.5;
  h+=tex.r*.084+tex.g*.023;
  // Differentiate the long waves in (a,z). Interpolate their tangent
  // slopes instead of reflecting a separate face normal per triangle.
  vec2 ds=vec2(9.92,10.914)*cos(phaseA)+.68*vec2(7.,-14.)*cos(phaseB);
  gradient=.049*ds+.061*cos(phi)*(vec2(5.,32.)+1.29*ds)+.029*vec2(4.,17.)*cos(phaseC);
  gradient.y+=gradient.x*eye.x*.64;
  gradient=gradient*(.24+z*.79)+vec2(0.,.79*h);
  h*=.24+z*.79;
  float y=.545+.78*z*z+.098*z-h-eye.y*(.78+z*.45);
  float energy=0.;
  for(int i=0;i<5;i++){
    vec4 tap=strikes[i];
    float age=time-tap.z;
    if(tap.w==0. || age>4.) continue;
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
in vec2 gradient;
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
  float slope=1./max(.035,abs(.098+1.56*z-eye.y*.45-gradient.y));
  float crest=smoothstep(.97,4.7,slope);
  vec3 normal=normalize(vec3(-gradient.x*.45,1.,-gradient.y*.45));
  vec2 source=sun();
  vec3 L=normalize(vec3(source.x-pos.x,.61-source.y,-.29-z));
  vec3 V=normalize(vec3(-pos.x,.42,1.56-z));
  vec3 halfDir=normalize(L+V);
  float spec=pow(abs(dot(normal,halfDir)),23.);
  float path=exp(-abs(pos.x-source.x*(1.-z*.55)-.112*sin(z*14.)*z)*mix(16.,4.,z));
  vec3 ink=shade();
  vec3 jade=tint(vec3(.022,.42,.439),vec3(.49,.165,.253),vec3(.044,.234,.436));
  vec3 gold=gilt();
  vec3 mist=tint(vec3(.68,.73,.628),vec3(.79,.42,.353),vec3(.187,.43,.60));
  float body=.21+silk.g*1.15+.17*fold+fine.r*.35+loom.z*2.4;
  vec3 paint=mix(ink,jade,clamp(body+crest*.4,0.,1.));
  float luminous=clamp(path*.72+crest*.37+silk.b*.4,0.,1.);
  paint+=jade*.34*luminous;
  // Integrate a repeating strip over the pixel footprint. Unresolved
  // threads converge to their mean coverage instead of beating at grazing angles.
  float thread=w*201.;
  float aa=max(length(vec2(dFdx(thread),dFdy(thread))),.045);
  float breadth=.085+.085*smoothstep(.04,.32,aa);
  vec2 edge=thread+vec2(-.56,.56)*aa+.5*breadth;
  vec2 area=floor(edge)*breadth+min(fract(edge),vec2(breadth));
  float cover=(area.y-area.x)/(1.12*aa);
  float wire=mix(cover,breadth,smoothstep(.35,.9,aa));
  float strand=w*8.4+.16+silk.g*.46;
  float spread=fwidth(strand)*.34;
  float seam=abs(fract(strand)-.5);
  float vein=exp(-seam*14.);
  float leaf=pow(max(0.,.52+silk.g*.99+fine.r*.65),3.);
  float spark=grain(gl_FragCoord.xy);
  float foil=texture(haze,st*vec2(4.,9.)+fine.b*.16).g;
  float fire=smoothstep(.54,1.16,crest*.56+leaf*.48+vein*.51+foil*.32+path*.42);
  float softness=inversesqrt(1.+pow(spread*110.,2.));
  float braid=softness*(exp(-seam*114.*softness)+exp(-abs(seam-.026)*146.*softness)*.52);
  float light=(.052+wire*.78)*(crest*.64+.24+leaf*.5);
  light+=vein*(.19+wire*.85+leaf*.55)+crest*leaf*.47;
  light*=.23+luminous*.91+leaf*.36;
  light+=fire*(.39+wire*.95+spark*.19+smoothstep(.55,.73,foil)*.82);
  light+=braid*(.45+path*.63+spark*.17);
  light+=pulse*(.24+wire+leaf*.48);
  light*=1.+spark*.21+fine.g*.32;
  light+=spec*(.21+.78*wire+.54*vein+.37*leaf)*(.35+path);
  paint+=gold*light*vec3(1.,.91,.82);
  float depth=exp(-z*5.);
  paint=mix(paint,mist+gold*(path*.4+(silk.r+fine.g*.5)*.32),depth*.99);
  paint+=gold*path*exp(-z*3.5)*(.42+spark*.21);
  color=vec4(finish(paint,screen(pos),gl_FragCoord.xy),smoothstep(.006,.125,z));
}`;
