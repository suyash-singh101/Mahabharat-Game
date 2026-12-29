// Common boundary condition for terrestrial paths, river and sky.
// The horizon is illuminated by a broad forward dust lobe and diffuse
// light from the upper sky. Restrict short wavelength light near the sun.
export const distantAir=/* glsl */`
 vec3 farAir(vec3 v){
   float a=length(v-uSunDir);
   float forward=.216/(.216+a*a);
   float band=1.-smoothstep(.01,.19,max(0.,v.y));
   float high=smoothstep(8.,235.,cameraPosition.y);
   vec3 blue=mix(vec3(.121,.157,.198),vec3(.119,.182,.249),high);
   vec3 scattered=mix(blue,vec3(.868,.347,.117),forward);
   float dusk=exp(-5.7*a*a);
   vec3 glow=vec3(.081,.044,.019)*((.31+.94*dusk)*band+.51/(1.+21.*a*a));
   return (scattered+glow)*mix(.74,1.,smoothstep(-.25,-.01,v.y));
 }
`
