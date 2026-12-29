// Clip a triangle against the open interior of a finite shape. After clipping
// the two caps, project onto XZ and test the entire polygon against the disk.
function clip(poly, axis, sign, half) {
  const result = [];
  for (let j = 0; j < poly.length; j++) {
    const a = poly[j],
      b = poly[(j + 1) % poly.length];
    const u = half - sign * a[axis],
      v = half - sign * b[axis];
    if (u > 0) result.push(a);
    if (u > 0 !== v > 0) result.push(a.clone().lerp(b, u / (u - v)));
  }
  return result;
}
export function crosses(poly, shape, scale, inset) {
  const h = shape.height * 0.5 - inset / scale;
  if (h <= 0) return false;
  poly = clip(clip(poly, "y", 1, h), "y", -1, h);
  if (!poly.length) return false;
  if (shape.width) {
    for (const [axis, half] of [
      ["x", shape.width / 2 - inset],
      ["z", shape.depth / 2 - inset],
    ]) {
      if (half <= 0) return false;
      poly = clip(clip(poly, axis, 1, half), axis, -1, half);
    }
    return !!poly.length;
  }
  const r = shape.radiusTop - inset;
  if (r <= 0) return false;
  let inside = false;
  for (let j = 0; j < poly.length; j++) {
    const a = poly[j],
      b = poly[(j + 1) % poly.length],
      x = b.x - a.x,
      z = b.z - a.z;
    const t = Math.min(
      1,
      Math.max(0, -(a.x * x + a.z * z) / (x * x + z * z || 1)),
    );
    if ((a.x + t * x) ** 2 + (a.z + t * z) ** 2 < r * r) return true;
    if (a.z > 0 !== b.z > 0 && a.x - (a.z * x) / z > 0) inside = !inside;
  }
  return inside;
}
export function skinCrosses(
  vertices,
  index,
  min,
  max,
  inv,
  shape,
  scale,
  inset,
  v,
) {
  const local = (k) => v.clone().fromArray(vertices, k).applyMatrix4(inv);
  for (let i = 0; i < index.length; i += 3) {
    const a = index[i] * 3,
      b = index[i + 1] * 3,
      c = index[i + 2] * 3;
    if (
      Math.max(vertices[a], vertices[b], vertices[c]) < min.x ||
      Math.min(vertices[a], vertices[b], vertices[c]) > max.x ||
      Math.max(vertices[a + 1], vertices[b + 1], vertices[c + 1]) < min.y ||
      Math.min(vertices[a + 1], vertices[b + 1], vertices[c + 1]) > max.y ||
      Math.max(vertices[a + 2], vertices[b + 2], vertices[c + 2]) < min.z ||
      Math.min(vertices[a + 2], vertices[b + 2], vertices[c + 2]) > max.z
    )
      continue;
    if (crosses([local(a), local(b), local(c)], shape, scale, inset))
      return i / 3;
  }
  return -1;
}
