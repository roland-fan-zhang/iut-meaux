import { CONFIG } from './config.js';

// Mode veille : quand personne ne touche l'écran, la caméra enchaîne les vues, tourne
// lentement, montre un itinéraire et rejoue de temps en temps l'apparition par balayage.

export function createAttract({ rig, viewFor, routes, onEnter, onExit, showItinerary, hideItinerary, showViewPlace, replayIntro }) {
  const { stepSeconds, rotateSpeed } = CONFIG.attract;
  const sequence = ['ensemble', 'parvis', 'route', 'entree', 'parking', 'dessus'];
  let active = false;
  let timer = 0;
  let step = 0;
  let cycles = 0;

  function run(name) {
    if (name === 'route' && routes.length) {
      showItinerary(routes[cycles % routes.length].id, { fromAttract: true });
      return;
    }
    hideItinerary();
    showViewPlace(name); // repère de la vue (entrée, entrée du parking…)
    const view = viewFor(name);
    if (view) rig.flyTo(view, 4.5);
  }

  return {
    get active() {
      return active;
    },

    enter() {
      if (active) return;
      active = true;
      timer = 0;
      step = 0;
      rig.controls.autoRotateSpeed = rotateSpeed;
      onEnter();
      run(sequence[0]);
    },

    exit() {
      if (!active) return;
      active = false;
      rig.controls.autoRotate = false;
      onExit();
    },

    update(dt) {
      if (!active) return;
      rig.controls.autoRotate = !rig.animating;
      timer += dt;
      if (timer < stepSeconds) return;
      timer = 0;
      step = (step + 1) % sequence.length;
      if (step === 0) {
        cycles++;
        if (cycles % 2 === 0) {
          hideItinerary();
          replayIntro(); // une fois sur deux, on rejoue l'apparition
          return;
        }
      }
      run(sequence[step]);
    },
  };
}
