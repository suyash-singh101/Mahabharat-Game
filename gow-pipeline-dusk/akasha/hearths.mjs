// The field, volume, dynamic lamps and deployment all reference one set of centres.
export const sites=[
 [-12.75,-9.3,1.12],[17.3,-19.3,1.35],[-7.81,5.39,.716],[8.33,-2.86,.93],
 [-31.2,-38.1,1.76],[23,-54,1.83],[-27.2,12.7,1.36],[-8.1,34,1.46],[22.6,9.8,1.13],
 [5.61,-.855,.658],[-3.771,-8.36,.635],[-13.66,-21.92,1.49],[37.3,-7.1,1.572],
 [-37.2,46.4,2.49],[64.1,25.1,2.83],[-66.3,-39.1,2.92],[51.71,-52.06,2.07],
]

// Smoke centre at a height h above the emitter is (x + dx*h, z + dz*h).
// Lookup is by site index before the depth sort for transparency.
const heights=[18.7,13.1,7.93,12.32,21.5,13.8,19.6,18.8,16.9,7.81,6.92,12.3,18.3,20.1,16.1,13.,26.1]
export function plume(i){
 const seed=(i*.618034+.11)%1
 const a=(i*.392887+.25)%1
 return {dx:-.346-.608*a,dz:.027+.387*seed,top:heights[i]??13.1,seed}
}
export function drift(i){
 const {dx,dz}=plume(i)
 return [dx,dz]
}
