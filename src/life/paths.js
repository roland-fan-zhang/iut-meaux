// Outils sur les polylignes 2D (est/nord, en mètres).

export function polyline(pts) {
  const cum = [0];
  for (let i = 1; i < pts.length; i++) {
    cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  }
  return { pts, cum, length: cum[cum.length - 1] };
}

export function direction(a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const len = Math.hypot(dx, dy) || 1;
  return [dx / len, dy / len];
}

/** Point à l'abscisse s (prolongé en ligne droite au-delà des extrémités). */
export function pointAt(pl, s) {
  const { pts, cum } = pl;
  if (s <= 0) {
    const d = direction(pts[0], pts[1]);
    return [pts[0][0] + d[0] * s, pts[0][1] + d[1] * s];
  }
  if (s >= pl.length) {
    const k = pts.length - 1;
    const d = direction(pts[k - 1], pts[k]);
    const x = s - pl.length;
    return [pts[k][0] + d[0] * x, pts[k][1] + d[1] * x];
  }
  let lo = 0, hi = cum.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (cum[mid] <= s) lo = mid;
    else hi = mid;
  }
  const t = (s - cum[lo]) / Math.max(cum[hi] - cum[lo], 1e-9);
  return [pts[lo][0] + (pts[hi][0] - pts[lo][0]) * t, pts[lo][1] + (pts[hi][1] - pts[lo][1]) * t];
}

/** Angle signé (radians) pour passer de la direction a à la direction b ; positif = à gauche. */
export function signedAngle(a, b) {
  return Math.atan2(a[0] * b[1] - a[1] * b[0], a[0] * b[0] + a[1] * b[1]);
}

export const smoothstep = (a, b, x) => {
  const t = Math.min(Math.max((x - a) / (b - a), 0), 1);
  return t * t * (3 - 2 * t);
};

export const lerp = (a, b, t) => a + (b - a) * t;
