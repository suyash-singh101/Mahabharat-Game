// Lash tips and the lower strip already carry the cast's Blink targets.
// Depth and colour are evaluated on these meshes, not painted on the eye.
export function meniscus(s,u){
 Object.assign(s.uniforms,u)
 // Evaluate the concave film on the real strip in linear light. The
 // grazing sky and the brightest notch move with the view. Keep short
 // broken reflections through the centre, with broader pools at the ends.
 s.vertexShader=s.vertexShader
   .replace('varying vec3 glint;', 'varying vec3 glint; varying vec3 flFilm;')
   .replace('gl_Position=projectionMatrix*p;',`
     vec3 side=normalize(mat3(modelViewMatrix)*vec3(1.,0.,0.));
     vec3 view=normalize(-p.xyz);
     vec3 light=normalize(mat3(viewMatrix)*vec3(.294,.149,-.944));
     float crest=dot(normalize(view+light),side);
     flFilm=vec3(dot(n,view),dot(view,side),crest);
     gl_Position=projectionMatrix*p;`)
 s.fragmentShader=/* glsl */`
   varying vec2 st;
   varying vec3 glint,flFilm;
   uniform vec4 flEye,flDrive,flFilmLine;
   float pool(float x){return exp(-x*x);}
   void main(){
     float wet=flEye.x;
     float x=st.x;
     float phase=6.2831853*x;
     float v=st.y;
     float f=max(.001,fwidth(v));
     float width=.088+.114*wet;
     float sigma=sqrt(width*width+.098*f*f);
     float ripple=sin(phase*5.7+.51*sin(phase*19.));
     float d=v-.655+.071*ripple+.046*flFilm.y;
     float crest=pool(d/sigma)*min(1.,width/sigma);
     float edge=smoothstep(.025,.175,x)*(1.-smoothstep(.818,.979,x));
     float wave=.36+.215*sin(phase*2.63)+.157*sin(phase*12.31)+.21*cos(phase*3.79+.4);
     float cut=.62+.21*sin(phase*9.11+.51*ripple)+.14*sin(phase*17.41);
     float flecks=pool((x-.382+.131*flFilm.y)*47.)+.58*pool((x-.688-.207*flFilm.y)*39.);
     float highlight=pool((x-.49-.643*flFilm.z+.13*flFilm.y)*17.);
     float flash=pool((x-.246+.049*flFilm.z)*82.)+.5*pool((x-.768+.17*flFilm.y)*93.);
     float shine=crest*max(0.,.37*wave*cut+.47*highlight+.95*flecks+.61*flash);
     float lacuna=smoothstep(.27,.71,wave*cut+.29*highlight+.57*flecks+.43*flash+.095);
     float gate=mix(.116,1.,lacuna);
     vec3 sky=vec3(.127,.151,.179);
     vec3 tint=vec3(.154,.046,.029)+.17*glint;
     vec3 light=sky*(.103+.423*wave)+glint*.118+shine*vec3(.727,.746,.789);
     float opacity=(.142+crest*(.113+.61*cut)*gate+.18*shine)*sin(3.14159265*v);
     float visibility=edge*(1.-smoothstep(.51,.95,flDrive.z));
     gl_FragColor=vec4(mix(tint,light*flFilmLine.z,mix(.18,1.,gate)*crest),opacity*visibility*flFilmLine.w);
   }`
}
export function lashes(s,u){
 Object.assign(s.uniforms,u)
 s.vertexShader='attribute vec2 lashScale; uniform vec4 flFilmLine;\n'+s.vertexShader
   .replace('float width=abs(fibre.x)','float width=lashScale.x*flFilmLine.x*abs(fibre.x)')
   .replace('arc=vec4(melanin','arc=vec4(1.92*melanin')
   .replace('fibre.y*(width/hw)','lashScale.y*flFilmLine.y*(width/hw)')
 s.fragmentShader=s.fragmentShader.replace('1.31*alpha','1.22*alpha')
}
export function brows(s){
 s.vertexShader=s.vertexShader.replace('float width=abs(fibre.x)','float width=.926*abs(fibre.x)')
}

