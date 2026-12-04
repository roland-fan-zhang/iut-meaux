import { encode } from 'uqr';

// QR codes dessinés en SVG dans la page, sans réseau, à scanner avec un téléphone.
// Modules foncés sur fond blanc quel que soit le thème (les lecteurs en ont besoin),
// marge blanche de 4 modules comme le veut la norme.

/** SVG d'un QR code pour `text` (niveau de correction M : supporte un reflet sur l'écran). */
export function qrSvg(text, { margin = 4, ecc = 'M' } = {}) {
  const { size, data } = encode(text, { ecc, border: 0 });
  const full = size + margin * 2;
  let d = '';
  for (let row = 0; row < size; row++) {
    for (let col = 0; col < size; col++) {
      if (!data[row][col]) continue;
      // Modules foncés voisins sur une même ligne : un seul rectangle.
      let run = 1;
      while (col + run < size && data[row][col + run]) run++;
      d += `M${col + margin} ${row + margin}h${run}v1h${-run}z`;
      col += run - 1;
    }
  }
  return (
    `<svg viewBox="0 0 ${full} ${full}" xmlns="http://www.w3.org/2000/svg" shape-rendering="crispEdges" aria-hidden="true">` +
    `<rect width="${full}" height="${full}" fill="#fff"/><path d="${d}" fill="#111"/></svg>`
  );
}
