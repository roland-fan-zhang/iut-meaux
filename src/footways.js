// Classement des tronçons de route IGN : voie carrossable ou passage piéton.

const PATH_NATURES = new Set(['Sentier', 'Escalier']);

function distanceToPolyline([x, y], pts) {
  let best = Infinity;
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, ay] = pts[i], [bx, by] = pts[i + 1];
    const dx = bx - ax, dy = by - ay;
    const len2 = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / len2));
    best = Math.min(best, Math.hypot(x - (ax + dx * t), y - (ay + dy * t)));
  }
  return best;
}

/** Vrai si le tronçon est un sentier ou un passage piéton déclaré dans `extras.footways`. */
export function isFootway(road, extras) {
  if (PATH_NATURES.has(road.nature)) return true;
  const name = (road.name || '').toUpperCase();
  return (extras.footways ?? []).some(
    (f) => name.includes(f.name.toUpperCase()) && (!f.near || distanceToPolyline(f.near, road.pts) < 12),
  );
}
