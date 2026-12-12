export const skyFragment = `
varying vec3 vPosition;
uniform vec3 top, bottom;
uniform float time, storm, dusk, night;
float hash(vec2 p){
  vec3 q=fract(p.xyx*vec3(.1031,.103,.0973));
  q+=dot(q,q.yzx+33.33);
  return fract((q.x+q.y)*q.z);
}
float noise(vec2 p){
  vec2 i=floor(p), f=fract(p);
  f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
             mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);
}
float clouds(vec2 p){
  float n=0., a=.52;
  for(int i=0;i<6;i++){
    n+=a*noise(p);
    p=mat2(1.76,1.02,-1.02,1.76)*p+17.;
    a*=.49;
  }
  return n;
}
void main(){
  vec3 d=normalize(vPosition);
  vec3 sun=normalize(vec3(1.13,.299,-1.));
  float r=length(d-sun);
  float h=smoothstep(.045,.4,d.y);
  vec3 color=mix(bottom,top,pow(h,.54));
  color+=vec3(.24,.046,.037)*dusk*exp(-70.*pow(abs(d.y-.21),2.));
  float halo=exp(-r*4.3);
  color+=dusk*vec3(1.25,.45,.12)*halo;
  vec2 uv=d.xz/max(.09,d.y+.055)*1.9+vec2(time*.009,0.);
  uv.x += sin(uv.y*1.7)*.24;
  float n=clouds(uv*vec2(.89,1.44));
  float cirrus=clouds(uv*vec2(.78,4.6)+vec2(3.,time*.004));
  color+=smoothstep(.46,.78,cirrus)*smoothstep(.09,.29,d.y)*
    vec3(.24,.12,.075)*dusk;
  float cloud=smoothstep(.49-storm*.28,.74-storm*.16,n)*smoothstep(.045,.17,d.y);
  vec3 cloudColor=mix(mix(top*.78,bottom,.32),vec3(.16,.19,.235),storm);
  cloudColor+=dusk*vec3(1.,.32,.105)*(halo*1.3+.68)*(1.-smoothstep(.52,.73,n));
  cloudColor+=dusk*vec3(.35,.145,.045)*smoothstep(.48,.64,cirrus)*(1.-storm);
  color=mix(color,cloudColor,cloud*.82);
  color+=dusk*vec3(1.,.64,.24)*(.6*exp(-r*16.)+1.3*exp(-r*36.));
  color=mix(color,vec3(1.,.985,.8),dusk*(1.-smoothstep(.027,.028,r))*(1.-cloud*.36));
  float moon=length(d-normalize(vec3(.39,.29,-1.)));
  color+=night*vec3(.46,.65,.91)*(.18*exp(-moon*18.)+1.-smoothstep(.021,.022,moon));
  gl_FragColor=vec4(color,1.);
  #include <colorspace_fragment>
}`;
