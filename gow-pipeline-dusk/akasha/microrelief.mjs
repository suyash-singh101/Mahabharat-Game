// The grid resolves the low end of the scan. Ray march the *residual*
// relative to the three heights already rasterised, then trace a second
// short segment towards the sun. Depth and footprint shading stay on the
// underlying surface. All direct texture derivatives precede divergence.
export const sediment=/* glsl */`
  uniform vec4 uCrust;
  uniform vec3 uSoilSun;
  vec2 siltSurface(vec2 uv,vec3 eye,float base,float lod,float edge){
    vec3 d=normalize(eye);
    vec2 slope=vec2(1.,-1.)*(1.24/3.7)*d.xz/max(.136,d.y);
    slope*=edge;
    float extent=.0057;
    float steps=12.+24.*pow(1.-max(0.,d.y),1.32);
    float distance=extent, stride=2.*extent/steps;
    float lastGap=1.;
    float rate=.052*uCrust.x;
    for(int i=0;i<37;++i){
      float h=textureLod(uLoess,uv+slope*distance,lod).a;
      float delta=distance-(h-base)*rate;
      if(delta<0.){
        if(i>0){
          // At grazing incidence several height samples can fit inside
          // one step. Bracket the first obstruction before interpolating.
          float top=distance+stride;
          for(int j=0;j<4;j++){
            float m=.5*(distance+top);
            float gap=m-(textureLod(uLoess,uv+slope*m,lod).a-base)*rate;
            if(gap>.0){top=m;lastGap=gap;}
            else{distance=m;delta=gap;}
          }
          distance+=(top-distance)*clamp(-delta/max(.0000001,lastGap-delta),0.,1.);
        }
        break;
      }
      lastGap=delta;
      distance-=stride;
      if(distance< -extent){distance=-extent;break;}
    }
    return slope*distance;
  }
  float siltHorizon(vec2 st,float height,float lod) {
    float obstruction=0.;
    vec2 forward=uSoilSun.xz*vec2(1.,-1.)*(1.24/3.7);
    for(int i=0;i<13;i++){
      float f=(float(i)+1.)/13.;
      float ray=.001+f*f*.091;
      float top=textureLod(uLoess,st+forward*ray,lod+.8*f).a;
      float gap=(top-height)*.052-ray*uSoilSun.y;
      obstruction=max(obstruction,smoothstep(.00023,.00081+.036*ray,gap));
    }
    return obstruction;
  }
`

