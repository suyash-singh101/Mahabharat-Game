// Run before sorting for percentiles. Sliding windows include every
// presentation interval in order, including consecutive missed refreshes.
export function frameStats(intervals){
 let span=0,worst=0,total=0,late=0
 for(let i=0;i<intervals.length;i++){
   const dt=intervals[i]
   span+=dt;total+=dt
   if(i>=45)span-=intervals[i-45]
   if(i>=44&&span>worst)worst=span
   if(dt>1000/45)late++
 }
 return {mean:1000*intervals.length/total,floor:worst?45000/worst:null,late}
}
