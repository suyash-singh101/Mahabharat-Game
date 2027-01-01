// x, z, spread, height and yaw of each tree inside the road. Fitted
// against the actual boles, aerial roots and low crowns at both edges.
// The solver for the outer wood mustn't push a trunk into the fight.
export const grove=[
  [-13.447,-6.399,.719,1.28,-.619],[14.042,-4.186,.688,1.07,4.444],
  [9.829,11.051,.744,1.05,4.584],[-10.019,11.078,.743,1.34,.661],
  [-13.993,4.912,.652,.952,1.35],[5.453,13.84,.471,.81,1.213],
  [1.841,14.772,.702,1.52,2.864]
]
export const perimeter=[
  ...grove,
  [-24.47,-11,.62],[23.57,-6.07,.74],[-27,-18.26,1.35],[28,-19.3,1.13],[9.81,-37.81,.74],[-10.21,-44.33,.91]
 ]
