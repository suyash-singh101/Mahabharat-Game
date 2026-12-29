// Read the last view the player saw, once before the fixed combat steps.
// Three cameras look down local -Z. Drop pitch so looking down costs no speed.
export function cameraHeading(camera) {
  camera.updateWorldMatrix(true,false)
  const m=camera.matrixWorld.elements
  const x=-m[8], z=-m[10]
  // For an overhead view use screen-right to recover the ground heading.
  return x*x+z*z>1e-8 ? Math.atan2(x,z) : Math.atan2(m[2],-m[0])
}

// The field uses (sin yaw, cos yaw) in XZ. Screen-right is a negative turn.
export function movementYaw(viewYaw,right,forward) {
  return viewYaw-Math.atan2(right,forward)
}
