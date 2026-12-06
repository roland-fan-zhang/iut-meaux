import { CONFIG } from './config.js';
import { CONTENU } from './data/contenu.js';
import { qrSvg } from './qr.js';

// Interface tactile de la phase 4 : barre de vues, fiches, formations, itinéraires, mode veille.

const ICONS = {
  ensemble: '<path d="M12 3 3 8l9 5 9-5-9-5z"/><path d="M3 8v8l9 5 9-5V8"/><path d="M12 13v8"/>',
  porte: '<path d="M6 21V4h12v17"/><path d="M3 21h18"/><circle cx="14.5" cy="12.5" r="1"/>',
  parvis: '<circle cx="12" cy="4.5" r="1.8"/><path d="M12 7v6l-3 7M12 13l3 7M8 10h8"/>',
  // P centré dans son cadre (de x = 9 à 15,4 : à peine à droite du milieu, pour l'œil, à cause de la boucle).
  parking: '<rect x="4" y="3" width="16" height="18" rx="3"/><path d="M9 17V7h3.4a3 3 0 0 1 0 6H9"/>',
  plan: '<path d="M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3z"/><path d="M9 3v15M15 6v15"/>',
  formations: '<path d="M2 9l10-5 10 5-10 5z"/><path d="M6 11v5c3 2.5 9 2.5 12 0v-5"/><path d="M22 9v6"/>',
  telephone: '<rect x="7" y="2.5" width="10" height="19" rx="2.2"/><path d="M11 18.5h2"/>',
  chevron: '<path d="M9.5 5.5 16 12l-6.5 6.5"/>',
  vue360: '<circle cx="12" cy="12" r="2.6"/><path d="M8.2 15.7C5.1 15.1 3 13.7 3 12c0-2.2 4-4 9-4s9 1.8 9 4c0 1.9-3 3.5-7.2 3.9"/><path d="m11.4 13.9 2.4 2-2.4 2"/>',
  itineraires: '<circle cx="6" cy="18" r="2"/><circle cx="18" cy="6" r="2"/><path d="M8 18h6a3 3 0 0 0 0-6h-4a3 3 0 0 1 0-6h6"/>',
};

const icon = (name) =>
  `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICONS[name] ?? ''}</svg>`;

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// Élément de la liste d'un bâtiment : texte simple, ou bouton qui ouvre une vue à 360° ({ texte, panorama }).
const pointItem = (p) =>
  p.panorama
    ? `<li><button class="point-btn" data-panorama="${esc(p.panorama.image)}" data-label="${esc(p.panorama.titre ?? p.texte)}"><span>${esc(p.texte)}</span>${icon('vue360')}</button></li>`
    : `<li>${esc(p.texte ?? p)}</li>`;

export function createPanels({ onView, onItinerary, onItineraryClose, onPanelClose, onPanorama }) {
  const dockViews = document.getElementById('dock-views');
  const panel = document.getElementById('panel');
  const body = document.getElementById('panel-body');
  const chip = document.getElementById('route-chip');
  const chipText = document.getElementById('route-chip-text');
  const entranceLabel = document.getElementById('entrance-label');
  const entranceTag = entranceLabel.querySelector('.label-tag');
  const entranceName = entranceLabel.querySelector('.label-name');
  // Bouton 360° à gauche de l'étiquette : seul élément touchable de l'étiquette.
  const entrance360 = document.getElementById('entrance-360');
  entrance360.innerHTML = icon('vue360');
  entrance360.addEventListener('click', () => onPanorama?.(entrance360.dataset.panorama, entrance360.dataset.label));
  const qrOverlay = document.getElementById('qr-overlay');
  const startLabel = document.getElementById('start-label');
  const startName = document.getElementById('start-label-name');
  let kind = null; // contenu affiché dans le panneau : 'building', 'formations', 'itineraires'
  let routes = [];

  for (const v of CONFIG.views) {
    const b = document.createElement('button');
    b.className = 'dock-btn';
    b.dataset.view = v.id;
    b.innerHTML = `${icon(v.icon)}<span>${esc(v.label)}</span>`;
    b.addEventListener('click', () => onView(v.id));
    dockViews.append(b);
  }
  document.querySelector('[data-open="formations"]').innerHTML = `${icon('formations')}<span>Formations</span>`;
  document.querySelector('[data-open="itineraires"]').innerHTML = `${icon('itineraires')}<span>Itinéraires</span>`;
  document.querySelector('[data-open="formations"]').addEventListener('click', () => api.toggle('formations'));
  document.querySelector('[data-open="itineraires"]').addEventListener('click', () => api.toggle('itineraires'));
  document.getElementById('panel-close').addEventListener('click', () => {
    api.close();
    onPanelClose?.();
  });
  document.getElementById('route-chip-close').addEventListener('click', () => onItineraryClose());
  // QR code en grand : la croix ou un toucher à côté de la fenêtre le referment.
  document.getElementById('qr-close').addEventListener('click', () => api.hideQr());
  qrOverlay.addEventListener('click', (e) => {
    if (e.target === qrOverlay) api.hideQr();
  });

  // Boutons à l'intérieur du panneau (délégation).
  body.addEventListener('click', (e) => {
    const t = e.target.closest('button');
    if (!t) return;
    if (t.dataset.action) api.toggle(t.dataset.action, true);
    if (t.dataset.route) onItinerary(t.dataset.route);
    if (t.dataset.formation) api.showQr(CONTENU.formations.liste[Number(t.dataset.formation)]);
    if (t.dataset.panorama) onPanorama?.(t.dataset.panorama, t.dataset.label);
  });

  function open(newKind, html) {
    kind = newKind;
    body.innerHTML = html;
    body.scrollTop = 0;
    panel.hidden = false;
    panel.dataset.kind = newKind;
    for (const b of document.querySelectorAll('[data-open]')) b.classList.toggle('is-active', b.dataset.open === newKind);
  }

  const api = {
    get kind() {
      return panel.hidden ? null : kind;
    },

    setRoutes(list) {
      routes = list;
    },

    showBuilding(info, entry) {
      const c = entry ?? { nom: `Bâtiment ${info.num}`, description: '', points: [] };
      const height = info.h.toLocaleString('fr-FR', { maximumFractionDigits: 1 });
      open(
        'building',
        `<p class="panel-kicker">IUT de Meaux</p>
         <h2>${esc(c.nom)}</h2>
         ${c.description ? `<p class="panel-desc">${esc(c.description)}</p>` : ''}
         ${c.points?.length ? `<ul class="panel-points">${c.points.map(pointItem).join('')}</ul>` : ''}
         <p class="panel-meta">Hauteur : ${height} m</p>
         <div class="panel-actions">
           <button class="panel-btn is-primary" data-action="itineraires">${icon('itineraires')}<span>Venir jusqu'à l'entrée</span></button>
           <button class="panel-btn" data-action="formations">${icon('formations')}<span>Les formations</span></button>
           ${c.panorama ? `<button class="panel-btn" data-panorama="${esc(c.panorama.image)}" data-label="${esc(c.panorama.titre)}">${icon('vue360')}<span>${esc(c.panorama.bouton)}</span></button>` : ''}
         </div>`,
      );
    },

    showFormations() {
      const f = CONTENU.formations;
      open(
        'formations',
        `<p class="panel-kicker">IUT de Meaux</p>
         <h2>${esc(f.titre)}</h2>
         <p class="panel-desc">${esc(f.intro)}</p>
         ${f.scan ? `<p class="panel-scan">${icon('telephone')}<span>${esc(f.scan)}</span></p>` : ''}
         <div class="cards">${f.liste
           .map(
             (x, i) => {
               const text = `<div class="card-text">
                 <span class="card-sigle">${esc(x.sigle)}</span>
                 <h3>${esc(x.intitule)}</h3>
                 <p>${esc(x.resume)}</p>
                 ${x.parcours?.length ? `<p class="card-parcours">Parcours : ${x.parcours.map(esc).join(' · ')}</p>` : ''}
               </div>`;
               // Avec un lien, la carte entière se touche et ouvre le QR code en grand.
               return x.lien
                 ? `<button class="card card-btn" data-formation="${i}">${text}<span class="card-chevron">${icon('chevron')}</span></button>`
                 : `<article class="card">${text}</article>`;
             },
           )
           .join('')}</div>
         <p class="panel-foot">${esc(f.pied)}</p>`,
      );
    },

    showItineraries() {
      const t = CONTENU.itineraires;
      open(
        'itineraires',
        `<p class="panel-kicker">Itinéraires</p>
         <h2>${esc(t.titre)}</h2>
         <p class="panel-desc">${esc(t.intro)}</p>
         <div class="route-list">${routes
           .map(
             (r) => `<button class="route-btn" data-route="${esc(r.id)}">
               ${icon('itineraires')}<span class="route-name">${esc(r.label)}</span>
               <span class="route-time">≈ ${r.minutes} min</span>
             </button>`,
           )
           .join('')}</div>`,
      );
    },

    toggle(which, force = false) {
      if (!force && api.kind === which) return api.close();
      if (which === 'formations') api.showFormations();
      if (which === 'itineraires') api.showItineraries();
    },

    /** QR code d'une formation, en grand au centre de l'écran. */
    showQr(formation) {
      if (!formation?.lien) return;
      document.getElementById('qr-sigle').textContent = formation.sigle;
      document.getElementById('qr-title').textContent = CONTENU.formations.titreQr ?? 'Fiche formation';
      const code = document.getElementById('qr-code');
      code.innerHTML = qrSvg(formation.lien);
      code.setAttribute('aria-label', `QR code : fiche de la formation ${formation.intitule}`);
      qrOverlay.hidden = false;
    },

    hideQr() {
      qrOverlay.hidden = true;
    },

    close() {
      api.hideQr();
      panel.hidden = true;
      kind = null;
      for (const b of document.querySelectorAll('[data-open]')) b.classList.remove('is-active');
    },

    setActiveView(id) {
      for (const b of dockViews.children) b.classList.toggle('is-active', b.dataset.view === id);
    },

    showRouteChip(label, minutes) {
      chipText.textContent = `${label} · environ ${minutes} min à pied`;
      chip.hidden = false;
    },

    hideRouteChip() {
      chip.hidden = true;
    },

    /** withTag : pastille « Arrivée » quand un itinéraire mène à l'entrée. */
    placeEntranceLabel(x, y, visible, withTag = true, name = 'Entrée principale', panorama = null) {
      entranceLabel.hidden = !visible;
      if (!visible) return;
      entranceTag.hidden = !withTag;
      if (entranceName.textContent !== name) entranceName.textContent = name;
      entrance360.hidden = !panorama;
      if (panorama && entrance360.dataset.panorama !== panorama) {
        entrance360.dataset.panorama = panorama;
        entrance360.dataset.label = name;
      }
      entranceLabel.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`;
    },

    /** Étiquette « Départ » (arrêt de bus…) au premier point de l'itinéraire. */
    placeStartLabel(x, y, visible, name = '') {
      startLabel.hidden = !visible;
      if (!visible) return;
      if (startName.textContent !== name) startName.textContent = name;
      startLabel.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`;
    },

    // Mode veille : pas de bandeau, seulement la barre du bas atténuée.
    showAttract() {
      document.body.classList.add('is-attract');
    },

    hideAttract() {
      document.body.classList.remove('is-attract');
    },
  };
  return api;
}
