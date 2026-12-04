// Éléments d'interface superposés à la scène 3D.

export function createUI() {
  const label = document.getElementById('label');
  const labelTag = document.getElementById('label-tag');
  const labelName = document.getElementById('label-name');
  const labelMeta = document.getElementById('label-meta');
  const hint = document.getElementById('hint');
  const message = document.getElementById('message');
  const debug = document.getElementById('debug');

  const formatHeight = (h) => `${h.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} m de haut`;

  return {
    showLabel(info, name) {
      labelTag.hidden = !info.iut;
      labelName.textContent = name || `Bâtiment ${info.num}`;
      labelMeta.textContent = formatHeight(info.h);
      label.hidden = false;
    },
    hideLabel() {
      label.hidden = true;
    },
    placeLabel(x, y, visible) {
      label.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`;
      label.style.visibility = visible ? 'visible' : 'hidden';
    },
    showHint() {
      hint.classList.remove('is-hidden');
    },
    hideHint() {
      hint.classList.add('is-hidden');
    },
    showMessage(text) {
      message.textContent = text;
      message.hidden = false;
    },
    toggleDebug(force) {
      debug.hidden = force === undefined ? !debug.hidden : !force;
    },
    get debugVisible() {
      return !debug.hidden;
    },
    setDebug(text) {
      debug.textContent = text;
    },
  };
}
