/**
 * Largest-Triangle-Three-Buckets: picks `limit` points that keep a line's shape, spikes included
 * (decision 165). Points must be in x order. A bucket that holds a gap (`null`) keeps the gap.
 */
export function thin<P extends readonly [unknown, number | null]>(
  points: readonly P[],
  xOf: (point: P, index: number) => number,
  limit: number,
): readonly P[] {
  const n = points.length;
  if (n <= limit || limit < 3) return points;
  const out: P[] = [points[0]!];
  const every = (n - 2) / (limit - 2);
  let a = 0;
  for (let bucket = 0; bucket < limit - 2; bucket++) {
    // The average of the next bucket is the triangle's third corner.
    const nextStart = Math.floor((bucket + 1) * every) + 1;
    const nextEnd = Math.min(Math.floor((bucket + 2) * every) + 1, n);
    let avgX = 0;
    let avgY = 0;
    let count = 0;
    for (let j = nextStart; j < nextEnd; j++) {
      const y = points[j]![1];
      if (y === null) continue;
      avgX += xOf(points[j]!, j);
      avgY += y;
      count++;
    }
    const ax = xOf(points[a]!, a);
    const ay = points[a]![1] ?? 0;
    if (count) {
      avgX /= count;
      avgY /= count;
    } else {
      avgX = ax;
      avgY = ay;
    }

    const start = Math.floor(bucket * every) + 1;
    const end = Math.floor((bucket + 1) * every) + 1;
    let chosen = start;
    let best = -1;
    let gap = -1;
    for (let j = start; j < end; j++) {
      const y = points[j]![1];
      if (y === null) {
        if (gap < 0) gap = j;
        continue;
      }
      const area = Math.abs((ax - avgX) * (y - ay) - (ax - xOf(points[j]!, j)) * (avgY - ay));
      if (area > best) {
        best = area;
        chosen = j;
      }
    }
    if (gap >= 0) chosen = gap;
    out.push(points[chosen]!);
    a = chosen;
  }
  out.push(points[n - 1]!);
  return out;
}
