export const clothClock={value:0}
export const freeHem=name=>/Regalia (silk brocade|madder|gold damascene)/.test(name)
export const hemBend=/* glsl */`
    #include <begin_vertex>
    float skirt=(1.-smoothstep(.48,.886,position.y))*smoothstep(.44,.48,position.y);
    float ripple=loomTime*5.75+position.x*10.+position.z*6.+position.y*7.;
    transformed.xz+=skirt*vec2(.013*sin(ripple)+.006*sin(2.13*ripple),.009*cos(1.3*ripple-.6)+.006*sin(2.11*ripple));
    transformed.y+=skirt*.004*cos(ripple*1.47);
 `
