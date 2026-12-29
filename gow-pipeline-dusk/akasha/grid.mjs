// Samples stay dense across the wheel lane, then ease out to the perimeter.
// Adjacent bands share vertices and normals. There are no skirts or LOD seams.
function gridAxis(start, bands) {
  const values = [start]
  for (const [end, count, curve = 0] of bands) {
    for (let i = 1; i <= count; ++i) {
      const t = i / count
      values.push(start + (end - start) * (t + curve * t * (t - 1)))
    }
    start = end
  }
  return values
}

export const xs = gridAxis(-478, [[-238, 24], [-80, 66], [-18, 43, -0.76], [-5, 92, -.67], [5, 472], [18, 92, .67], [80, 43, 0.76], [238, 66], [478, 24]])
export const zs = gridAxis(-478, [[-238, 24], [-80, 66], [-22, 43, -0.76], [-12, 50], [-6, 89, -.68], [4, 472], [14, 84, .72], [80, 43, 0.76], [238, 66], [478, 24]])

